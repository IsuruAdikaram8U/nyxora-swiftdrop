package com.nyxora.swiftdrop.parcel.domain.repository;

import com.nyxora.swiftdrop.parcel.domain.entity.Parcel;
import com.nyxora.swiftdrop.parcel.domain.enums.ParcelStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Spring Data JPA repository for {@link Parcel}.
 * Provides tracking, sender, merchant, and courier-based parcel lookup operations.
 */
@Repository
public interface ParcelRepository extends JpaRepository<Parcel, UUID> {

    /** Public tracking lookup — no authentication required (whitelisted in Gateway). */
    Optional<Parcel> findByTrackingNumber(String trackingNumber);

    /** Returns all parcels booked by a given customer (by their auth_db user UUID). */
    List<Parcel> findBySenderUserId(UUID senderUserId);

    /** Returns paginated parcels booked by a customer. */
    Page<Parcel> findBySenderUserId(UUID senderUserId, Pageable pageable);

    /** Returns paginated parcels booked by a customer filtered by status. */
    Page<Parcel> findBySenderUserIdAndCurrentStatus(UUID senderUserId, ParcelStatus currentStatus, Pageable pageable);

    /**
     * Searches a customer's parcels across tracking number, recipient name, dropoff address,
     * and origin/destination zone names (case-insensitive), with optional status filtering.
     */
    @Query("""
            SELECT p FROM Parcel p
            LEFT JOIN p.originZone oz
            LEFT JOIN p.destinationZone dz
            WHERE p.senderUserId = :senderUserId
              AND (:status IS NULL OR p.currentStatus = :status)
              AND (
                   LOWER(p.trackingNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                OR LOWER(p.recipientName)  LIKE LOWER(CONCAT('%', :search, '%'))
                OR LOWER(p.dropoffAddress) LIKE LOWER(CONCAT('%', :search, '%'))
                OR LOWER(oz.zoneName)      LIKE LOWER(CONCAT('%', :search, '%'))
                OR LOWER(dz.zoneName)      LIKE LOWER(CONCAT('%', :search, '%'))
              )
            """)
    Page<Parcel> searchCustomerOrders(
            @Param("senderUserId") UUID senderUserId,
            @Param("status") ParcelStatus status,
            @Param("search") String search,
            Pageable pageable);

    /** Returns all parcels booked under a merchant account. */
    List<Parcel> findByMerchantId(UUID merchantId);

    /** Returns paginated parcels booked under a merchant account. */
    Page<Parcel> findByMerchantId(UUID merchantId, Pageable pageable);

    /** Returns paginated parcels booked under a merchant account filtered by status. */
    Page<Parcel> findByMerchantIdAndCurrentStatus(UUID merchantId, ParcelStatus currentStatus, Pageable pageable);

    /** Count total orders for a merchant. */
    long countByMerchantId(UUID merchantId);

    /** Count orders for a merchant by status. */
    long countByMerchantIdAndCurrentStatus(UUID merchantId, ParcelStatus currentStatus);

    /** Sum of merchant discounts recorded across all of a merchant's orders (0 when none). */
    @Query("SELECT COALESCE(SUM(p.discountAmount), 0) FROM Parcel p WHERE p.merchantId = :merchantId")
    BigDecimal sumDiscountAmountByMerchantId(@Param("merchantId") UUID merchantId);

    /**
     * Returns active deliveries assigned to a specific courier.
     * Used by the Dispatcher (UC19) to check workload before assigning new parcels.
     */
    List<Parcel> findByAssignedCourierIdAndCurrentStatus(UUID courierId, ParcelStatus status);

    /** Returns all parcels assigned to a courier (all statuses). */
    List<Parcel> findByAssignedCourierId(UUID courierId);

    /** Check that a generated tracking number does not already exist. */
    boolean existsByTrackingNumber(String trackingNumber);
}
