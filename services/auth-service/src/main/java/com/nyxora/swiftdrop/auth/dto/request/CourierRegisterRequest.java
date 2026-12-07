package com.nyxora.swiftdrop.auth.dto.request;

import com.nyxora.swiftdrop.auth.entity.enums.VehicleType;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Payload for courier/rider driver registration (awaits admin approval).
 */
public record CourierRegisterRequest(
                @NotBlank(message = "Courier full name is required") @Size(min = 2, max = 150, message = "Full name must be between 2 and 150 characters") @Pattern(regexp = "^(?=.*[A-Za-z])[A-Za-z\\s.'-]{2,150}$", message = "Full name must contain valid letters and cannot consist of numbers or symbols") String fullName,

                @NotBlank(message = "Email is required") @Email(message = "Email format is invalid") @Size(max = 255, message = "Email must not exceed 255 characters") String email,

                @NotBlank(message = "Password is required") @Size(min = 8, max = 100, message = "Password must be between 8 and 100 characters") @Pattern(regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,100}$", message = "Password must include uppercase, lowercase, a number, and a special character") String password,

                @NotBlank(message = "Phone number is required") @Pattern(regexp = "^(\\+94|0)[1-9][0-9]{8}$", message = "Phone number must be a valid 10-digit Sri Lankan number (e.g., 0771234567 or +94771234567)") String phoneNumber,

                @NotNull(message = "Vehicle type is required (MOTORCYCLE, THREE_WHEELER, VAN, TRUCK)") VehicleType vehicleType,

                @NotBlank(message = "Vehicle license plate number is required") @Size(min = 4, max = 20, message = "License plate must be between 4 and 20 characters") @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d)[A-Za-z0-9 -]{4,20}$", message = "License plate must be 4-20 characters containing letters and numbers (e.g., WP-CA-1234)") String licensePlate,

                Integer assignedZoneId) {
}
