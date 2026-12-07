package com.nyxora.swiftdrop.parcel.proof;

import com.nyxora.swiftdrop.parcel.domain.entity.Parcel;
import com.nyxora.swiftdrop.parcel.domain.entity.ParcelStatusHistory;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelStatus;
import com.nyxora.swiftdrop.parcel.domain.repository.ParcelRepository;
import com.nyxora.swiftdrop.parcel.domain.repository.ParcelStatusHistoryRepository;
import com.nyxora.swiftdrop.parcel.exception.ResourceNotFoundException;
import com.nyxora.swiftdrop.parcel.proof.dto.DeliveryProofResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("DeliveryProofService Unit Tests")
class DeliveryProofServiceTest {

    @Mock
    private ParcelRepository parcelRepository;

    @Mock
    private ParcelStatusHistoryRepository parcelStatusHistoryRepository;

    @InjectMocks
    private DeliveryProofServiceImpl proofService;

    private UUID parcelId;
    private UUID senderUserId;
    private UUID merchantId;
    private Parcel parcel;
    private ParcelStatusHistory deliveredEntry;

    @BeforeEach
    void setUp() {
        parcelId = UUID.randomUUID();
        senderUserId = UUID.randomUUID();
        merchantId = UUID.randomUUID();

        parcel = Parcel.builder()
                .id(parcelId)
                .trackingNumber("SD-20261107-7K9P2X")
                .senderUserId(senderUserId)
                .currentStatus(ParcelStatus.DELIVERED)
                .build();

        deliveredEntry = ParcelStatusHistory.builder()
                .parcel(parcel)
                .status(ParcelStatus.DELIVERED)
                .updatedByUserId(UUID.randomUUID())
                .deliveryNote("Left with security desk")
                .recipientSignatureName("Kamal Perera")
                .proofPhotoUrl("/api/v1/parcels/proofs/photo.png")
                .signatureImageUrl("/api/v1/parcels/proofs/signature.png")
                .build();
        deliveredEntry.setCreatedAt(Instant.parse("2026-11-08T10:15:00Z"));
    }

    @Test
    @DisplayName("throws IllegalArgumentException when parcelId is null")
    void getDeliveryProof_nullParcelId_throws() {
        assertThatThrownBy(() -> proofService.getDeliveryProof(null, senderUserId, null, Collections.emptyList()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Parcel ID cannot be null.");
    }

    @Test
    @DisplayName("throws IllegalArgumentException when requester user ID is null")
    void getDeliveryProof_nullRequester_throws() {
        assertThatThrownBy(() -> proofService.getDeliveryProof(parcelId, null, null, Collections.emptyList()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Requester user ID cannot be null.");
    }

    @Test
    @DisplayName("throws ResourceNotFoundException when parcel does not exist")
    void getDeliveryProof_parcelMissing_throws() {
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> proofService.getDeliveryProof(parcelId, senderUserId, null, Collections.emptyList()))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("was not found");
    }

    @Test
    @DisplayName("throws AccessDeniedException when requester is neither sender nor merchant")
    void getDeliveryProof_stranger_throwsAccessDenied() {
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));
        UUID stranger = UUID.randomUUID();

        assertThatThrownBy(() -> proofService.getDeliveryProof(
                parcelId, stranger, null, List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("denies a stranger when authorities are null")
    void getDeliveryProof_nullAuthorities_strangerDenied() {
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));
        UUID stranger = UUID.randomUUID();

        assertThatThrownBy(() -> proofService.getDeliveryProof(parcelId, stranger, null, null))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("denies a merchant whose ID does not match the parcel's merchant")
    void getDeliveryProof_wrongMerchant_throwsAccessDenied() {
        parcel.setMerchantId(merchantId);
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));

        assertThatThrownBy(() -> proofService.getDeliveryProof(
                parcelId, UUID.randomUUID(), UUID.randomUUID(),
                List.of(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("returns proof details to the sender")
    void getDeliveryProof_sender_returnsProof() {
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));
        when(parcelStatusHistoryRepository.findFirstByParcel_IdAndStatusOrderByCreatedAtDesc(
                parcelId, ParcelStatus.DELIVERED)).thenReturn(Optional.of(deliveredEntry));

        DeliveryProofResponse response = proofService.getDeliveryProof(
                parcelId, senderUserId, null, List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER")));

        assertThat(response.getTrackingNumber()).isEqualTo("SD-20261107-7K9P2X");
        assertThat(response.getRecipientSignatureName()).isEqualTo("Kamal Perera");
        assertThat(response.getProofPhotoUrl()).isEqualTo("/api/v1/parcels/proofs/photo.png");
        assertThat(response.getSignatureImageUrl()).isEqualTo("/api/v1/parcels/proofs/signature.png");
        assertThat(response.getDeliveryNote()).isEqualTo("Left with security desk");
        assertThat(response.getDeliveredAt()).isEqualTo(Instant.parse("2026-11-08T10:15:00Z"));
        assertThat(response.getCurrentStatus()).isEqualTo(ParcelStatus.DELIVERED);
    }

    @Test
    @DisplayName("returns proof to the owning merchant identified by X-Merchant-Id")
    void getDeliveryProof_merchantHeader_returnsProof() {
        parcel.setMerchantId(merchantId);
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));
        when(parcelStatusHistoryRepository.findFirstByParcel_IdAndStatusOrderByCreatedAtDesc(
                parcelId, ParcelStatus.DELIVERED)).thenReturn(Optional.of(deliveredEntry));

        DeliveryProofResponse response = proofService.getDeliveryProof(
                parcelId, UUID.randomUUID(), merchantId, List.of(new SimpleGrantedAuthority("ROLE_MERCHANT")));

        assertThat(response.getParcelId()).isEqualTo(parcelId);
    }

    @Test
    @DisplayName("returns proof to a merchant whose user ID equals the parcel's merchant ID")
    void getDeliveryProof_merchantUserIdFallback_returnsProof() {
        parcel.setMerchantId(merchantId);
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));
        when(parcelStatusHistoryRepository.findFirstByParcel_IdAndStatusOrderByCreatedAtDesc(
                parcelId, ParcelStatus.DELIVERED)).thenReturn(Optional.of(deliveredEntry));

        DeliveryProofResponse response = proofService.getDeliveryProof(
                parcelId, merchantId, null, List.of(new SimpleGrantedAuthority("ROLE_MERCHANT")));

        assertThat(response.getParcelId()).isEqualTo(parcelId);
    }

    @Test
    @DisplayName("allows an admin who does not own the parcel")
    void getDeliveryProof_admin_returnsProof() {
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));
        when(parcelStatusHistoryRepository.findFirstByParcel_IdAndStatusOrderByCreatedAtDesc(
                parcelId, ParcelStatus.DELIVERED)).thenReturn(Optional.of(deliveredEntry));

        DeliveryProofResponse response = proofService.getDeliveryProof(
                parcelId, UUID.randomUUID(), null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));

        assertThat(response.getRecipientSignatureName()).isEqualTo("Kamal Perera");
    }

    @Test
    @DisplayName("throws ResourceNotFoundException when the parcel has not been delivered yet")
    void getDeliveryProof_notDelivered_throwsNotFound() {
        parcel.setCurrentStatus(ParcelStatus.IN_TRANSIT);
        when(parcelRepository.findById(parcelId)).thenReturn(Optional.of(parcel));
        when(parcelStatusHistoryRepository.findFirstByParcel_IdAndStatusOrderByCreatedAtDesc(
                parcelId, ParcelStatus.DELIVERED)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> proofService.getDeliveryProof(
                parcelId, senderUserId, null, List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("not available until");
    }
}
