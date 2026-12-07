package com.nyxora.swiftdrop.auth.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Payload for merchant partner registration (awaits admin approval).
 */
public record MerchantRegisterRequest(
        @NotBlank(message = "Contact person full name is required")
        @Size(min = 2, max = 150, message = "Full name must be between 2 and 150 characters")
        @Pattern(
                regexp = "^(?=.*[A-Za-z])[A-Za-z\\s.'-]{2,150}$",
                message = "Full name must contain valid letters and cannot consist of numbers or symbols"
        )
        String fullName,

        @NotBlank(message = "Account email is required")
        @Email(message = "Email format is invalid")
        @Size(max = 255, message = "Email must not exceed 255 characters")
        String email,

        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 100, message = "Password must be between 8 and 100 characters")
        @Pattern(
                regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,100}$",
                message = "Password must include uppercase, lowercase, a number, and a special character"
        )
        String password,

        @NotBlank(message = "Contact phone number is required")
        @Pattern(
                regexp = "^(\\+94|0)[1-9][0-9]{8}$",
                message = "Phone number must be a valid 10-digit Sri Lankan number (e.g., 0771234567 or +94771234567)"
        )
        String phoneNumber,

        @NotBlank(message = "Registered business name is required")
        @Size(min = 2, max = 200, message = "Business name must be between 2 and 200 characters")
        @Pattern(
                regexp = "^(?=.*[A-Za-z]).{2,200}$",
                message = "Business name must include valid letters"
        )
        String businessName,

        @NotBlank(message = "Business registration number / Tax ID is required")
        @Size(min = 3, max = 100, message = "Registration number must be between 3 and 100 characters")
        @Pattern(
                regexp = "^[A-Za-z0-9][A-Za-z0-9/-]{2,99}$",
                message = "Registration number must be 3-100 alphanumeric characters (hyphens and slashes allowed)"
        )
        String registrationNumber,

        @Size(max = 500, message = "Webhook URL must not exceed 500 characters")
        String webhookUrl
) {}
