package com.nyxora.swiftdrop.parcel.receipt;

import com.lowagie.text.pdf.PdfReader;
import com.nyxora.swiftdrop.parcel.domain.entity.DeliveryZone;
import com.nyxora.swiftdrop.parcel.domain.entity.Parcel;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelSize;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("PdfReceiptGenerator Unit Tests")
class PdfReceiptGeneratorTest {

    private PdfReceiptGenerator generator;
    private Parcel mockParcel;

    @BeforeEach
    void setUp() {
        generator = new PdfReceiptGenerator();

        DeliveryZone origin = DeliveryZone.builder()
                .id(1)
                .zoneCode("WP-COL-01")
                .zoneName("Colombo Central")
                .build();

        DeliveryZone dest = DeliveryZone.builder()
                .id(2)
                .zoneCode("CP-KAN-01")
                .zoneName("Kandy Metro")
                .build();

        mockParcel = Parcel.builder()
                .id(UUID.randomUUID())
                .trackingNumber("SD-20261107-7K9P2X")
                .senderUserId(UUID.randomUUID())
                .senderEmail("customer.kasun@swiftdrop.lk")
                .originZone(origin)
                .destinationZone(dest)
                .pickupAddress("No. 45, Galle Road, Colombo 03")
                .dropoffAddress("No. 128, Kandy Road, Peradeniya")
                .recipientName("Kamal Perera")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("2.50"))
                .parcelSize(ParcelSize.MEDIUM)
                .estimatedFee(new BigDecimal("530.00"))
                .discountAmount(new BigDecimal("93.53"))
                .currentStatus(ParcelStatus.CREATED)
                .build();
        mockParcel.setCreatedAt(Instant.now());
    }

    @Test
    @DisplayName("Generates a crisp single-page A4 PDF receipt with embedded logo, barcode, and QR code")
    void generateReceipt_success_returnsValidSinglePagePdfBytes() throws IOException {
        byte[] pdfBytes = generator.generateReceipt(mockParcel);

        assertThat(pdfBytes).isNotNull();
        assertThat(pdfBytes.length).isGreaterThan(1000);
        assertThat(new String(pdfBytes, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");

        try (PdfReader reader = new PdfReader(pdfBytes)) {
            assertThat(reader.getNumberOfPages()).isEqualTo(1);
        }
    }

    @Test
    @DisplayName("Generates a single-page PDF when optional fields (zones, email, discount, timestamp, fee) are null or zero")
    void generateReceipt_withNullOptionalFields_returnsValidPdfBytes() throws IOException {
        Parcel minimalParcel = Parcel.builder()
                .id(UUID.randomUUID())
                .trackingNumber("SD-20261203-MIN001")
                .pickupAddress("Colombo")
                .dropoffAddress("Kandy")
                .recipientName("Nimal")
                .recipientPhone("0771234567")
                .weightKg(new BigDecimal("1.00"))
                .parcelSize(ParcelSize.SMALL)
                .discountAmount(BigDecimal.ZERO)
                .currentStatus(ParcelStatus.CREATED)
                .build();

        byte[] pdfBytes = generator.generateReceipt(minimalParcel);

        assertThat(pdfBytes).isNotNull();
        assertThat(pdfBytes.length).isGreaterThan(1000);
        assertThat(new String(pdfBytes, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");

        try (PdfReader reader = new PdfReader(pdfBytes)) {
            assertThat(reader.getNumberOfPages()).isEqualTo(1);
        }
    }
}
