package com.nyxora.swiftdrop.parcel.receipt;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.oned.Code128Writer;
import com.google.zxing.qrcode.QRCodeWriter;
import com.lowagie.text.Anchor;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.nyxora.swiftdrop.common.security.util.PiiMaskingUtil;
import com.nyxora.swiftdrop.parcel.domain.entity.Parcel;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Map;

/**
 * Enterprise-grade digital delivery receipt and logistics waybill generator.
 * Uses OpenPDF to construct structured, single-page A4 documents with the
 * SwiftDrop brand mark, linear Code-128 hub barcode, and live tracking QR code.
 */
@Slf4j
@Component
public class PdfReceiptGenerator {

    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter
            .ofPattern("yyyy-MM-dd HH:mm:ss 'UTC'").withZone(ZoneOffset.UTC);

    private static final ClassPathResource LOGO_RESOURCE = new ClassPathResource("assets/swiftdrop-logo.png");
    private static final String PUBLIC_TRACK_BASE_URL = "https://swiftdrop-nyxora.duckdns.org/track/";
    private static final String PUBLIC_TRACK_DISPLAY_PREFIX = "swiftdrop-nyxora.duckdns.org/track/";

    // Corporate Color Palette aligned with SwiftDrop brand identity
    private static final Color BRAND_NAVY = new Color(15, 23, 42); // Slate 900 (#0F172A)
    private static final Color BRAND_BLUE = new Color(2, 132, 199); // Sky 600 (#0284C7)
    private static final Color BRAND_ORANGE = new Color(249, 115, 22); // Orange 500 (#F97316)
    private static final Color ACCENT_EMERALD = new Color(5, 150, 105); // Emerald 600 (#059669)
    private static final Color BG_LIGHT = new Color(248, 250, 252); // Slate 50 (#F8FAFC)
    private static final Color BG_SETTLEMENT = new Color(239, 246, 255); // Blue 50 (#EFF6FF)
    private static final Color BORDER_SETTLE = new Color(191, 219, 254); // Blue 200 (#BFDBFE)
    private static final Color BORDER_SUBTLE = new Color(226, 232, 240); // Slate 200 (#E2E8F0)
    private static final Color TEXT_MUTED = new Color(100, 116, 139); // Slate 500 (#64748B)
    private static final Color TEXT_SUBTLE = new Color(148, 163, 184); // Slate 400 (#94A3B8)

    /**
     * Generates a complete digital PDF delivery receipt with an embedded SwiftDrop
     * logo,
     * Code-128 tracking barcode, and scannable live-tracking QR code.
     *
     * @param parcel the persisted parcel entity with zone and pricing data
     * @return raw PDF document byte array
     */
    public byte[] generateReceipt(Parcel parcel) {
        log.debug("Generating digital PDF receipt for trackingNumber={}", parcel.getTrackingNumber());

        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document document = new Document(PageSize.A4, 30, 30, 26, 24);
            PdfWriter.getInstance(document, baos);
            document.open();

            // 1. Tri-Tone Brand Accent Stripe & Corporate Header with Logo
            addHeader(document, parcel);

            // 2. Linear Code-128 Barcode & Tracking Number
            addBarcode(document, parcel.getTrackingNumber());

            // 3. Sender (Origin) & Recipient (Destination) Dual Cards with Gutter
            addPartyDetails(document, parcel);

            // 4. Logistics Specifications 4-Column Matrix
            addShipmentDetails(document, parcel);

            // 5. Settlement & Discount Summary Card
            addTotalChargeCard(document, parcel);

            // 6. Chain of Custody & Delivery Handover Sign-off Block
            addHandoverSignoff(document);

            // 7. Terms of Carriage, Support & Scannable QR Verification Footer
            addFooter(document, parcel.getTrackingNumber());

            document.close();
            return baos.toByteArray();

        } catch (DocumentException | IOException | WriterException ex) {
            log.error("Failed to generate PDF delivery receipt for parcel {}: {}",
                    parcel.getId(), PiiMaskingUtil.maskText(ex.getMessage()));
            throw new IllegalStateException("Failed to generate digital PDF delivery receipt.", ex);
        }
    }

    private void addHeader(Document document, Parcel parcel) throws DocumentException, IOException {
        // Tri-tone brand bar (Blue + Brand Orange + Navy) matching the SwiftDrop emblem
        PdfPTable stripeTable = new PdfPTable(3);
        stripeTable.setWidthPercentage(100);
        stripeTable.setWidths(new float[] { 58, 14, 28 });

        stripeTable.addCell(createAccentBarCell(BRAND_BLUE));
        stripeTable.addCell(createAccentBarCell(BRAND_ORANGE));
        stripeTable.addCell(createAccentBarCell(BRAND_NAVY));

        stripeTable.setSpacingAfter(10);
        document.add(stripeTable);

        // Main Header: Left = Logo + Brand Identity, Right = Document Classification +
        // Status
        PdfPTable headerTable = new PdfPTable(2);
        headerTable.setWidthPercentage(100);
        headerTable.setWidths(new float[] { 62, 38 });
        headerTable.setSpacingAfter(10);

        // Nested brand lockup (Logo image beside company title)
        PdfPTable brandLockup = new PdfPTable(2);
        brandLockup.setWidthPercentage(100);
        brandLockup.setWidths(new float[] { 17, 83 });

        Image logoImage = Image.getInstance(LOGO_RESOURCE.getContentAsByteArray());
        logoImage.scaleToFit(42, 42);

        PdfPCell logoCell = new PdfPCell(logoImage, false);
        logoCell.setBorder(Rectangle.NO_BORDER);
        logoCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        logoCell.setPaddingRight(8);
        brandLockup.addCell(logoCell);

        Font brandFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 17, BRAND_NAVY);
        Font subtitleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, BRAND_BLUE);
        Font contactFont = FontFactory.getFont(FontFactory.HELVETICA, 7.5f, TEXT_MUTED);

        PdfPCell brandTextCell = new PdfPCell();
        brandTextCell.setBorder(Rectangle.NO_BORDER);
        brandTextCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        brandTextCell.addElement(new Paragraph("SWIFTDROP LOGISTICS", brandFont));
        brandTextCell.addElement(new Paragraph("Smart Island-Wide Express Logistics Platform", subtitleFont));
        brandTextCell.addElement(new Paragraph(
                "Colombo, Sri Lanka  \u2022  support@swiftdrop.lk  \u2022  +94 11 234 5678", contactFont));
        brandLockup.addCell(brandTextCell);

        PdfPCell leftCell = new PdfPCell(brandLockup);
        leftCell.setBorder(Rectangle.NO_BORDER);
        leftCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        headerTable.addCell(leftCell);

        // Right Column: Document Title & Issued Timestamp
        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12, BRAND_NAVY);
        Font metaLabelFont = FontFactory.getFont(FontFactory.HELVETICA, 8, TEXT_MUTED);

        PdfPCell rightCell = new PdfPCell();
        rightCell.setBorder(Rectangle.NO_BORDER);
        rightCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        rightCell.setHorizontalAlignment(Element.ALIGN_RIGHT);

        Paragraph docTitle = new Paragraph("DELIVERY RECEIPT", titleFont);
        docTitle.setAlignment(Element.ALIGN_RIGHT);
        rightCell.addElement(docTitle);

        String issuedAt = parcel.getCreatedAt() != null ? DATE_TIME_FORMATTER.format(parcel.getCreatedAt()) : "N/A";
        Paragraph docDate = new Paragraph("Issued: " + issuedAt, metaLabelFont);
        docDate.setAlignment(Element.ALIGN_RIGHT);
        docDate.setSpacingBefore(3);
        rightCell.addElement(docDate);

        headerTable.addCell(rightCell);
        document.add(headerTable);
    }

    private PdfPCell createAccentBarCell(Color color) {
        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(color);
        cell.setFixedHeight(4);
        cell.setBorder(Rectangle.NO_BORDER);
        return cell;
    }


    private void addBarcode(Document document, String trackingNumber) throws IOException, DocumentException {
        Code128Writer barcodeWriter = new Code128Writer();
        BitMatrix bitMatrix = barcodeWriter.encode(trackingNumber, BarcodeFormat.CODE_128, 400, 62);

        ByteArrayOutputStream barcodeBaos = new ByteArrayOutputStream();
        MatrixToImageWriter.writeToStream(bitMatrix, "PNG", barcodeBaos);
        Image barcodeImg = Image.getInstance(barcodeBaos.toByteArray());
        barcodeImg.setAlignment(Element.ALIGN_CENTER);
        barcodeImg.scalePercent(62);

        PdfPTable barcodeTable = new PdfPTable(1);
        barcodeTable.setWidthPercentage(100);
        barcodeTable.setSpacingAfter(12);

        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(BG_LIGHT);
        cell.setBorderColor(BORDER_SUBTLE);
        cell.setBorderWidth(1f);
        cell.setPaddingTop(10);
        cell.setPaddingBottom(10);
        cell.setPaddingLeft(12);
        cell.setPaddingRight(12);
        cell.setHorizontalAlignment(Element.ALIGN_CENTER);

        cell.addElement(barcodeImg);

        Font trackingFont = FontFactory.getFont(FontFactory.COURIER_BOLD, 13, BRAND_NAVY);
        Paragraph trackingText = new Paragraph(trackingNumber, trackingFont);
        trackingText.setAlignment(Element.ALIGN_CENTER);
        trackingText.setSpacingBefore(4);
        cell.addElement(trackingText);

        barcodeTable.addCell(cell);
        document.add(barcodeTable);
    }

    private void addPartyDetails(Document document, Parcel parcel) throws DocumentException {
        PdfPTable table = new PdfPTable(3);
        table.setWidthPercentage(100);
        table.setWidths(new float[] { 49, 2, 49 });
        table.setSpacingAfter(10);

        Font sectionTitleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, BRAND_BLUE);
        Font fieldLabelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 7.5f, TEXT_MUTED);
        Font fieldValueFont = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, BRAND_NAVY);
        Font highlightValueFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.8f, BRAND_NAVY);

        // Sender Card (Origin Hub)
        PdfPCell senderCell = new PdfPCell();
        senderCell.setBackgroundColor(BG_LIGHT);
        senderCell.setBorderColor(BORDER_SUBTLE);
        senderCell.setPadding(10);

        Paragraph senderHeader = new Paragraph("ORIGIN / PICKUP HUB", sectionTitleFont);
        senderHeader.setSpacingAfter(4);
        senderCell.addElement(senderHeader);

        senderCell.addElement(new Paragraph("Logistics Zone", fieldLabelFont));
        String originZoneText = parcel.getOriginZone() != null
                ? parcel.getOriginZone().getZoneName() + " (" + parcel.getOriginZone().getZoneCode() + ")"
                : "Standard Origin Zone";
        Paragraph originZonePara = new Paragraph(originZoneText, highlightValueFont);
        originZonePara.setSpacingAfter(4);
        senderCell.addElement(originZonePara);

        senderCell.addElement(new Paragraph("Pickup Street Address", fieldLabelFont));
        Paragraph pickupPara = new Paragraph(parcel.getPickupAddress(), fieldValueFont);
        pickupPara.setSpacingAfter(4);
        senderCell.addElement(pickupPara);

        String senderRef = parcel.getSenderEmail() != null
                ? parcel.getSenderEmail()
                : (parcel.getSenderUserId() != null ? parcel.getSenderUserId().toString() : "Direct Customer Handover");
        senderCell.addElement(new Paragraph("Sender Reference", fieldLabelFont));
        senderCell.addElement(new Paragraph(senderRef, fieldValueFont));
        table.addCell(senderCell);

        // Visual Gutter
        table.addCell(createSpacerCell());

        // Recipient Card (Destination Dropoff)
        PdfPCell recipientCell = new PdfPCell();
        recipientCell.setBackgroundColor(BG_LIGHT);
        recipientCell.setBorderColor(BORDER_SUBTLE);
        recipientCell.setPadding(10);

        Paragraph recipientHeader = new Paragraph("DESTINATION / DROPOFF HUB", sectionTitleFont);
        recipientHeader.setSpacingAfter(4);
        recipientCell.addElement(recipientHeader);

        recipientCell.addElement(new Paragraph("Recipient Name & Contact", fieldLabelFont));
        String recipientLine = parcel.getRecipientName() + "  \u2022  " + parcel.getRecipientPhone();
        Paragraph recipientPara = new Paragraph(recipientLine, highlightValueFont);
        recipientPara.setSpacingAfter(4);
        recipientCell.addElement(recipientPara);

        recipientCell.addElement(new Paragraph("Destination Logistics Zone", fieldLabelFont));
        String destZoneText = parcel.getDestinationZone() != null
                ? parcel.getDestinationZone().getZoneName() + " (" + parcel.getDestinationZone().getZoneCode() + ")"
                : "Standard Destination Zone";
        Paragraph destZonePara = new Paragraph(destZoneText, highlightValueFont);
        destZonePara.setSpacingAfter(4);
        recipientCell.addElement(destZonePara);

        recipientCell.addElement(new Paragraph("Delivery Street Address", fieldLabelFont));
        recipientCell.addElement(new Paragraph(parcel.getDropoffAddress(), fieldValueFont));
        table.addCell(recipientCell);

        document.add(table);
    }

    private void addShipmentDetails(Document document, Parcel parcel) throws DocumentException {
        PdfPTable table = new PdfPTable(4);
        table.setWidthPercentage(100);
        table.setWidths(new float[] { 25, 25, 25, 25 });
        table.setSpacingAfter(10);

        Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 7f, TEXT_MUTED);
        Font valFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.5f, BRAND_NAVY);

        addSpecCell(table, "PARCEL WEIGHT", parcel.getWeightKg() + " kg", labelFont, valFont);
        addSpecCell(table, "SIZE TIER", String.valueOf(parcel.getParcelSize()), labelFont, valFont);
        addSpecCell(table, "ORIGIN HUB CODE",
                parcel.getOriginZone() != null ? parcel.getOriginZone().getZoneCode() : "N/A", labelFont, valFont);
        addSpecCell(table, "DESTINATION HUB CODE",
                parcel.getDestinationZone() != null ? parcel.getDestinationZone().getZoneCode() : "N/A", labelFont,
                valFont);

        document.add(table);
    }

    private void addSpecCell(PdfPTable table, String label, String value, Font labelFont, Font valFont) {
        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(Color.WHITE);
        cell.setBorderColor(BORDER_SUBTLE);
        cell.setPadding(8);
        cell.addElement(new Paragraph(label, labelFont));
        Paragraph valPara = new Paragraph(value, valFont);
        valPara.setSpacingBefore(2);
        cell.addElement(valPara);
        table.addCell(cell);
    }

    private void addTotalChargeCard(Document document, Parcel parcel) throws DocumentException {
        PdfPTable table = new PdfPTable(2);
        table.setWidthPercentage(100);
        table.setWidths(new float[] { 65, 35 });
        table.setSpacingAfter(10);

        Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, BRAND_NAVY);
        Font discountFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8f, ACCENT_EMERALD);
        Font valFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15, BRAND_BLUE);

        PdfPCell leftCell = new PdfPCell();
        leftCell.setBackgroundColor(BG_SETTLEMENT);
        leftCell.setBorderColor(BORDER_SETTLE);
        leftCell.setPadding(11);
        leftCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        leftCell.addElement(new Paragraph("TOTAL SETTLEMENT AMOUNT", labelFont));

        if (parcel.getDiscountAmount() != null && parcel.getDiscountAmount().compareTo(BigDecimal.ZERO) > 0) {
            Paragraph discountPara = new Paragraph(
                    "Tier Discount Applied: -LKR " + formatCurrency(parcel.getDiscountAmount()),
                    discountFont);
            discountPara.setSpacingBefore(3);
            leftCell.addElement(discountPara);
        }
        table.addCell(leftCell);

        PdfPCell rightCell = new PdfPCell();
        rightCell.setBackgroundColor(BG_SETTLEMENT);
        rightCell.setBorderColor(BORDER_SETTLE);
        rightCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        rightCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        rightCell.setPadding(10);

        Paragraph valPara = new Paragraph("LKR " + formatCurrency(parcel.getEstimatedFee()), valFont);
        valPara.setAlignment(Element.ALIGN_RIGHT);
        rightCell.addElement(valPara);
        table.addCell(rightCell);

        document.add(table);
    }

    private void addHandoverSignoff(Document document) throws DocumentException {
        PdfPTable table = new PdfPTable(3);
        table.setWidthPercentage(100);
        table.setWidths(new float[] { 49, 2, 49 });
        table.setSpacingAfter(10);

        Font boxTitleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8f, BRAND_BLUE);
        Font smallLabel = FontFactory.getFont(FontFactory.HELVETICA, 7f, TEXT_MUTED);
        Font lineFont = FontFactory.getFont(FontFactory.HELVETICA, 7.2f, TEXT_SUBTLE);

        PdfPCell courierCell = new PdfPCell();
        courierCell.setBackgroundColor(Color.WHITE);
        courierCell.setBorderColor(BORDER_SUBTLE);
        courierCell.setPadding(9);

        courierCell.addElement(new Paragraph("1. COURIER PICKUP & DISPATCH HANDOVER", boxTitleFont));
        courierCell.addElement(new Paragraph("Received parcel in sealed, tamper-evident condition.", smallLabel));
        courierCell.addElement(new Paragraph(" \nCourier ID / Name: __________________________", lineFont));
        courierCell.addElement(new Paragraph("Pickup Timestamp:  __________________________", lineFont));
        courierCell.addElement(new Paragraph("Courier Signature: __________________________", lineFont));
        table.addCell(courierCell);

        table.addCell(createSpacerCell());

        PdfPCell recipientCell = new PdfPCell();
        recipientCell.setBackgroundColor(Color.WHITE);
        recipientCell.setBorderColor(BORDER_SUBTLE);
        recipientCell.setPadding(9);

        recipientCell.addElement(new Paragraph("2. RECIPIENT PROOF OF DOORSTEP DELIVERY", boxTitleFont));
        recipientCell
                .addElement(new Paragraph("Delivered intact in satisfactory condition at destination.", smallLabel));
        recipientCell.addElement(new Paragraph(" \nRecipient Signature: ________________________", lineFont));
        recipientCell.addElement(new Paragraph("National ID / NIC:   ________________________", lineFont));
        recipientCell.addElement(new Paragraph("Received Date/Time:  ________________________", lineFont));
        table.addCell(recipientCell);

        document.add(table);
    }

    private void addFooter(Document document, String trackingNumber)
            throws DocumentException, IOException, WriterException {
        PdfPTable footerTable = new PdfPTable(3);
        footerTable.setWidthPercentage(100);
        footerTable.setWidths(new float[] { 54, 2, 44 });
        footerTable.setSpacingBefore(2);

        Font headingFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 7.5f, BRAND_NAVY);
        Font bulletTitleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 6.5f, BRAND_NAVY);
        Font bodyFont = FontFactory.getFont(FontFactory.HELVETICA, 6.5f, TEXT_MUTED);
        Font linkFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 6.5f, BRAND_BLUE);
        Font trackUrlFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 5.8f, BRAND_BLUE);

        // Left Card: Terms & Conditions of Carriage
        PdfPCell termsCell = new PdfPCell();
        termsCell.setBackgroundColor(BG_LIGHT);
        termsCell.setBorderColor(BORDER_SUBTLE);
        termsCell.setPadding(9);

        Paragraph termsTitle = new Paragraph("TERMS & CONDITIONS OF CARRIAGE", headingFont);
        termsTitle.setSpacingAfter(4);
        termsCell.addElement(termsTitle);

        Paragraph p1 = new Paragraph();
        p1.add(new Phrase("\u2022 Standard Liability: ", bulletTitleFont));
        p1.add(new Phrase("Carried subject to SwiftDrop Logistics Standard Carriage Regulations.", bodyFont));
        termsCell.addElement(p1);

        Paragraph p2 = new Paragraph();
        p2.add(new Phrase("\u2022 Fragile Packaging: ", bulletTitleFont));
        p2.add(new Phrase("Sender certifies items are packed to withstand multi-hub sorting.", bodyFont));
        termsCell.addElement(p2);

        Paragraph p3 = new Paragraph();
        p3.add(new Phrase("\u2022 Damage Claims: ", bulletTitleFont));
        p3.add(new Phrase("Claims must be registered in writing within 48 hours of delivery.", bodyFont));
        termsCell.addElement(p3);

        footerTable.addCell(termsCell);
        footerTable.addCell(createSpacerCell());

        // Right Card: Support & Live QR Tracking Verification
        PdfPTable supportInner = new PdfPTable(2);
        supportInner.setWidthPercentage(100);
        supportInner.setWidths(new float[] { 74, 26 });

        PdfPCell supportTextCell = new PdfPCell();
        supportTextCell.setBorder(Rectangle.NO_BORDER);
        supportTextCell.setVerticalAlignment(Element.ALIGN_MIDDLE);

        Paragraph supportTitle = new Paragraph("SUPPORT & VERIFICATION", headingFont);
        supportTitle.setSpacingAfter(4);
        supportTextCell.addElement(supportTitle);

        Paragraph s1 = new Paragraph();
        s1.add(new Phrase("Dispatch Desk: ", bulletTitleFont));
        s1.add(new Phrase("+94 11 234 5678", linkFont));
        supportTextCell.addElement(s1);

        String fullTrackingUrl = PUBLIC_TRACK_BASE_URL + trackingNumber;
        Anchor trackAnchor = new Anchor(PUBLIC_TRACK_DISPLAY_PREFIX + trackingNumber, trackUrlFont);
        trackAnchor.setReference(fullTrackingUrl);

        Paragraph s2 = new Paragraph();
        s2.add(new Phrase("Track Online:\n", bulletTitleFont));
        s2.add(trackAnchor);
        supportTextCell.addElement(s2);
        supportInner.addCell(supportTextCell);

        Image qrImage = createTrackingQrImage(fullTrackingUrl);
        qrImage.scaleToFit(46, 46);
        PdfPCell qrCell = new PdfPCell(qrImage, false);
        qrCell.setBorder(Rectangle.NO_BORDER);
        qrCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        qrCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        supportInner.addCell(qrCell);

        PdfPCell supportWrapperCell = new PdfPCell(supportInner);
        supportWrapperCell.setBackgroundColor(BG_LIGHT);
        supportWrapperCell.setBorderColor(BORDER_SUBTLE);
        supportWrapperCell.setPadding(9);
        footerTable.addCell(supportWrapperCell);

        document.add(footerTable);

        Font copyrightFont = FontFactory.getFont(FontFactory.HELVETICA, 6.5f, TEXT_SUBTLE);
        Paragraph copyright = new Paragraph(
                "\u00A9 2026 SwiftDrop Logistics (Pvt) Ltd. All rights reserved. Registered express courier service in Sri Lanka.",
                copyrightFont);
        copyright.setAlignment(Element.ALIGN_CENTER);
        copyright.setSpacingBefore(6);
        document.add(copyright);
    }

    private Image createTrackingQrImage(String trackingUrl) throws WriterException, IOException, DocumentException {
        QRCodeWriter qrWriter = new QRCodeWriter();
        BitMatrix matrix = qrWriter.encode(
                trackingUrl,
                BarcodeFormat.QR_CODE,
                140,
                140,
                Map.of(EncodeHintType.MARGIN, 1));
        ByteArrayOutputStream qrBaos = new ByteArrayOutputStream();
        MatrixToImageWriter.writeToStream(matrix, "PNG", qrBaos);
        return Image.getInstance(qrBaos.toByteArray());
    }

    private PdfPCell createSpacerCell() {
        PdfPCell spacer = new PdfPCell();
        spacer.setBorder(Rectangle.NO_BORDER);
        return spacer;
    }

    private String formatCurrency(BigDecimal amount) {
        return amount != null ? String.format("%.2f", amount) : "0.00";
    }
}
