import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, Printer, ShieldCheck, Upload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiRequest, readPassportPhotoAsBase64 } from '../lib/api';
import type { IdCardPayload } from '../shared/types';

const LOGO_URL = '/assets/aistudio/SNCL_ACADEMY_LOGO_bc6aded6.png';

interface IdCardModalProps {
  card: IdCardPayload | null;
  userIdForPhotoUpload?: string;
  canUploadPhoto?: boolean;
  onPhotoUpdated?: (newDataUrl?: string) => void;
  onClose: () => void;
}

/** Deterministic bar widths (0.28..0.95) derived from ID string for clean vector barcode */
function buildBarcodePattern(seed: string): number[] {
  const text = `${seed}-SNCL-ID`.toUpperCase();
  const bars: number[] = [];
  for (let i = 0; i < 42; i++) {
    const code = text.charCodeAt(i % text.length);
    const val = ((code * 31 + i * 17) % 10) + 1;
    bars.push(val > 6 ? 2 : val > 3 ? 1.25 : 0.75);
  }
  return bars;
}

/** Load any URL or data URL into a PNG data URL suitable for jsPDF.addImage */
async function loadImageAsPngDataUrl(src: string, targetW?: number, targetH?: number): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = targetW || img.naturalWidth || 300;
        const h = targetH || img.naturalHeight || 300;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        // Center-crop cover when target aspect ratio is given (great for passport photos)
        if (targetW && targetH && img.naturalWidth && img.naturalHeight) {
          const srcRatio = img.naturalWidth / img.naturalHeight;
          const dstRatio = targetW / targetH;
          let sx = 0;
          let sy = 0;
          let sw = img.naturalWidth;
          let sh = img.naturalHeight;
          if (srcRatio > dstRatio) {
            sw = img.naturalHeight * dstRatio;
            sx = (img.naturalWidth - sw) / 2;
          } else if (srcRatio < dstRatio) {
            sh = img.naturalWidth / dstRatio;
            sy = (img.naturalHeight - sh) * 0.2; // favor head/face framing
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        } else {
          ctx.drawImage(img, 0, 0, w, h);
        }
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function truncateText(text: string, max: number): string {
  if (!text) return '—';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export const IdCardModal: React.FC<IdCardModalProps> = ({
  card,
  userIdForPhotoUpload,
  canUploadPhoto = false,
  onPhotoUpdated,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [localPhotoUrl, setLocalPhotoUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!card) return null;

  const isStaff = card.cardType === 'staff';
  const activePhotoUrl = localPhotoUrl || card.photoDataUrl || null;
  const barcode = buildBarcodePattern(`${card.idCode}-${card.verificationCode}`);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userIdForPhotoUpload) return;
    setMsg(null);
    setUploadingPhoto(true);
    try {
      const encoded = await readPassportPhotoAsBase64(file);
      const res = await apiRequest<{ photoDataUrl?: string }>(`/api/users/${userIdForPhotoUpload}/passport-photo`, {
        method: 'POST',
        body: { passportPhoto: encoded },
      });
      if (res.photoDataUrl) {
        setLocalPhotoUrl(res.photoDataUrl);
      } else {
        setLocalPhotoUrl(encoded.base64Data);
      }
      setMsg({ type: 'ok', text: 'Passport photograph updated. Your plastic ID card PDF is ready to download.' });
      onPhotoUpdated?.(res.photoDataUrl || encoded.base64Data);
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Could not update passport photograph.' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setMsg(null);
    try {
      // Exact ISO/IEC 7810 ID-1 (CR80 plastic ID card): 85.6mm x 54mm landscape
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [85.6, 54],
      });

      const W = 85.6;
      const H = 54;
      const navy: [number, number, number] = [15, 37, 87]; // #0F2557
      const navyDark: [number, number, number] = [10, 25, 62];
      const gold: [number, number, number] = [212, 160, 23]; // #D4A017
      const slate900: [number, number, number] = [15, 23, 42];
      const slate600: [number, number, number] = [71, 85, 105];
      const slate300: [number, number, number] = [203, 213, 225];
      const staffAccent: [number, number, number] = [88, 28, 135]; // Deep purple for staff badge strip

      const [logoDataUrl, photoPng] = await Promise.all([
        loadImageAsPngDataUrl(LOGO_URL),
        activePhotoUrl ? loadImageAsPngDataUrl(activePhotoUrl, 360, 440) : Promise.resolve(null),
      ]);

      // ================= PAGE 1: FRONT OF CR80 PLASTIC CARD =================
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, W, H, 'F');

      // Subtle light geometric band at bottom
      doc.setFillColor(248, 250, 252);
      doc.rect(0, 46.5, W, 7.5, 'F');

      // Top navy header band
      doc.setFillColor(...navy);
      doc.rect(0, 0, W, 13, 'F');

      // Gold accent stripe
      doc.setFillColor(...gold);
      doc.rect(0, 13, W, 1.3, 'F');

      // White logo box on top-left
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(3, 1.8, 9.4, 9.4, 1.2, 1.2, 'F');
      if (logoDataUrl) {
        doc.addImage(logoDataUrl, 'PNG', 3.5, 2.3, 8.4, 8.4);
      }

      // Header text
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('SNCL ACADEMY', 14.2, 6.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.7);
      doc.setTextColor(226, 232, 240);
      doc.text('VIRTUAL INTERNATIONAL SCHOOL · AFRICA · SAUDI ARABIA · ARAB NATIONS', 14.2, 9.2);

      // Card type badge (right side of header)
      const badgeColor = isStaff ? staffAccent : gold;
      doc.setFillColor(...badgeColor);
      doc.roundedRect(62.5, 3.2, 20.1, 6.2, 1, 1, 'F');
      doc.setTextColor(isStaff ? 255 : 15, isStaff ? 255 : 23, isStaff ? 255 : 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.4);
      doc.text(isStaff ? 'STAFF ID CARD' : 'STUDENT ID CARD', 72.55, 7.2, { align: 'center' });

      // Passport Photo frame (left side)
      const px = 3.5;
      const py = 17.2;
      const pw = 21.5;
      const ph = 26.2;
      doc.setDrawColor(...navy);
      doc.setLineWidth(0.4);
      doc.setFillColor(241, 245, 249);
      doc.rect(px, py, pw, ph, 'FD');

      if (photoPng) {
        doc.addImage(photoPng, 'PNG', px + 0.3, py + 0.3, pw - 0.6, ph - 0.6);
      } else {
        doc.setTextColor(100, 116, 139);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(4.8);
        doc.text('PASSPORT', px + pw / 2, py + ph / 2 - 1.2, { align: 'center' });
        doc.text('PHOTO', px + pw / 2, py + ph / 2 + 1.8, { align: 'center' });
      }

      // Details column (right side)
      const dx = 27.6;
      doc.setTextColor(...navy);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.text(truncateText(card.fullName.toUpperCase(), 28), dx, 20.6);

      // Position / Class subtitle
      doc.setTextColor(isStaff ? 88 : 30, isStaff ? 28 : 64, isStaff ? 135 : 175);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.text(truncateText(card.subtitle, 38), dx, 24.4);

      // Thin divider line
      doc.setDrawColor(...slate300);
      doc.setLineWidth(0.2);
      doc.line(dx, 25.8, W - 3.5, 25.8);

      // Highlighted ID Number Box
      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(...navy);
      doc.setLineWidth(0.25);
      doc.roundedRect(dx, 27.3, 54.5, 6.2, 0.8, 0.8, 'FD');
      doc.setTextColor(...slate600);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.4);
      doc.text(isStaff ? 'STAFF ID NUMBER' : 'STUDENT ID NUMBER', dx + 1.8, 29.7);
      doc.setTextColor(...navy);
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.6);
      doc.text(card.idCode, dx + 1.8, 32.5);

      // Compact two-column vital info grid
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.5);
      doc.setTextColor(...slate600);
      doc.text(isStaff ? 'DEPARTMENT' : 'ACADEMIC SESSION', dx, 36.6);
      doc.text(isStaff ? 'STATUS' : 'ENROLLMENT', dx + 31, 36.6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.7);
      doc.setTextColor(...slate900);
      doc.text(truncateText(card.departmentOrSession, 24), dx, 39.2);
      doc.setTextColor(6, 95, 70);
      doc.text(truncateText(card.statusLabel, 18), dx + 31, 39.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.5);
      doc.setTextColor(...slate600);
      doc.text(isStaff ? 'ASSIGNED LEVEL / ROLE' : 'NATIONALITY', dx, 42.1);
      doc.text('VALID THRU', dx + 31, 42.1);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.6);
      doc.setTextColor(...slate900);
      doc.text(
        truncateText(
          isStaff ? card.assignedClasses || card.secondaryLabel : card.nationalityOrLocation || card.secondaryLabel,
          24
        ),
        dx,
        44.5
      );
      doc.text(card.validThru, dx + 31, 44.5);

      // Bottom footer bar (Front)
      doc.setDrawColor(...gold);
      doc.setLineWidth(0.4);
      doc.line(0, 46.5, W, 46.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.7);
      doc.setTextColor(...navyDark);
      doc.text(`VERIFY CODE: ${card.verificationCode}`, 3.5, 50.8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...slate600);
      doc.text(`Issued: ${card.issuedAt}`, W - 3.5, 50.8, { align: 'right' });

      // ================= PAGE 2: BACK OF CR80 PLASTIC CARD =================
      doc.addPage([85.6, 54], 'landscape');
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, W, H, 'F');

      // Magnetic-style navy top strip
      doc.setFillColor(...navyDark);
      doc.rect(0, 0, W, 8.2, 'F');
      doc.setFillColor(...gold);
      doc.rect(0, 8.2, W, 1, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.text('OFFICIAL CREDENTIAL · PROPERTY OF SNCL ACADEMY', W / 2, 5.2, { align: 'center' });

      // Contact & Emergency Info
      doc.setTextColor(...slate900);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.1);
      doc.text('HOLDER CONTACT & VERIFICATION DETAILS', 4.5, 13.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.8);
      doc.setTextColor(...slate600);
      doc.text(`Email: ${truncateText(card.email, 42)}`, 4.5, 16.9);
      doc.text(`Phone: ${truncateText(card.phone || 'On File', 32)}`, 4.5, 19.8);
      doc.text(
        isStaff
          ? `Position: ${truncateText(card.subtitle, 42)}`
          : `Emergency Contact: ${truncateText(card.emergencyContact || 'Guardian on File', 38)}`,
        4.5,
        22.7
      );

      // Divider
      doc.setDrawColor(...slate300);
      doc.setLineWidth(0.2);
      doc.line(4.5, 25.2, W - 4.5, 25.2);

      // Terms / Return Notice
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.7);
      doc.setTextColor(...navy);
      doc.text('CONDITIONS OF ISSUE', 4.5, 28.4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.3);
      doc.setTextColor(...slate600);
      doc.text(
        'This card identifies an officially registered member of SNCL ACADEMY. It is non-transferable and',
        4.5,
        31.1
      );
      doc.text(
        'must be presented upon request. Verify authenticity anytime using the verification code on our website.',
        4.5,
        33.6
      );

      // Authorized Signature Line (left) & Offices (right)
      doc.setDrawColor(...slate900);
      doc.setLineWidth(0.25);
      doc.line(4.5, 41.2, 34, 41.2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.2);
      doc.setTextColor(...slate900);
      doc.text('Authorized Registrar / Admin', 4.5, 43.6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.1);
      doc.setTextColor(...slate600);
      doc.text('Riyadh Office: Al Olaya District, Riyadh, KSA', W - 4.5, 39.2, { align: 'right' });
      doc.text('Kano Office: Nassarawa GRA, Kano, Nigeria', W - 4.5, 41.6, { align: 'right' });
      doc.text('Web: snclacademy.edu · registrar@sncl.edu.ng', W - 4.5, 44.0, { align: 'right' });

      // Vector Barcode strip along the bottom
      doc.setFillColor(248, 250, 252);
      doc.rect(0, 45.8, W, 8.2, 'F');
      doc.setDrawColor(...slate300);
      doc.line(0, 45.8, W, 45.8);

      let bx = 13.5;
      doc.setFillColor(15, 23, 42);
      barcode.forEach((bw, idx) => {
        if (idx % 2 === 0) {
          doc.rect(bx, 47.0, bw * 0.62, 4.4, 'F');
        }
        bx += bw * 0.72 + 0.35;
      });

      doc.setFont('courier', 'bold');
      doc.setFontSize(4.2);
      doc.setTextColor(...slate600);
      doc.text(`${card.idCode}  |  ${card.verificationCode}`, W / 2, 53.1, { align: 'center' });

      doc.save(`SNCL-${isStaff ? 'STAFF' : 'STUDENT'}-ID-${card.idCode}.pdf`);
      setMsg({
        type: 'ok',
        text: 'CR80 plastic ID card PDF downloaded (Page 1: Front, Page 2: Back — 85.6mm × 54mm).',
      });
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to generate printable ID card PDF.',
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:bg-white print:p-0">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full shadow-2xl overflow-hidden print:border-0 print:shadow-none">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4 print:hidden">
          <div>
            <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-900" />
              {isStaff ? 'Official Staff ID Card (CR80 Plastic Print)' : 'Official Student ID Card (CR80 Plastic Print)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Exact ISO/IEC 7810 ID-1 plastic card size (<span className="font-mono">85.6mm × 54mm</span>) · Front &amp; Back PDF pages
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 cursor-pointer"
            aria-label="Close ID Card Preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Feedback */}
        {msg && (
          <div
            className={`mx-6 mt-5 p-3 rounded-lg border text-xs flex items-center gap-2 print:hidden ${
              msg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {msg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{msg.text}</span>
          </div>
        )}

        {/* Dual Card Preview (Front & Back) */}
        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* FRONT PREVIEW */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 print:hidden">
                Front Side (Page 1 of PDF)
              </div>
              <div
                className="w-full rounded-xl overflow-hidden border border-slate-300 shadow-md bg-white flex flex-col justify-between"
                style={{ aspectRatio: '85.6 / 54' }}
              >
                {/* Header */}
                <div>
                  <div className="bg-[#0F2557] px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded bg-white p-0.5 shrink-0 flex items-center justify-center">
                        <img
                          src={LOGO_URL}
                          alt="SNCL ACADEMY Logo"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-white font-extrabold text-xs tracking-tight leading-none truncate">
                          SNCL ACADEMY
                        </div>
                        <div className="text-[8px] text-slate-200 tracking-wide mt-0.5 truncate">
                          Africa · Saudi Arabia · Arab Nations
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-1 rounded text-[9px] font-extrabold tracking-wide whitespace-nowrap shrink-0 ${
                        isStaff ? 'bg-purple-800 text-white' : 'bg-[#D4A017] text-slate-950'
                      }`}
                    >
                      {isStaff ? 'STAFF ID' : 'STUDENT ID'}
                    </span>
                  </div>
                  <div className="h-1 bg-[#D4A017]" />
                </div>

                {/* Body */}
                <div className="flex-1 px-3.5 py-3 flex items-center gap-3 min-h-0">
                  <div className="w-[26%] aspect-[4/5] border-2 border-[#0F2557] bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                    {activePhotoUrl ? (
                      <img
                        src={activePhotoUrl}
                        alt={`${card.fullName} passport photograph`}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="text-[8px] font-bold text-slate-400 text-center leading-tight px-1">
                        PASSPORT PHOTO
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div>
                      <div className="text-sm font-extrabold text-[#0F2557] uppercase leading-tight truncate">
                        {card.fullName}
                      </div>
                      <div
                        className={`text-[10px] font-bold truncate ${
                          isStaff ? 'text-purple-900' : 'text-blue-800'
                        }`}
                      >
                        {card.subtitle}
                      </div>
                    </div>

                    <div className="bg-blue-50 border border-[#0F2557]/30 rounded px-2 py-1">
                      <div className="text-[8px] font-bold text-slate-500 uppercase tracking-wide leading-none">
                        {isStaff ? 'Staff ID Number' : 'Student ID Number'}
                      </div>
                      <div className="font-mono text-xs font-extrabold text-[#0F2557] mt-0.5 tabular-nums truncate">
                        {card.idCode}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[9px] leading-tight">
                      <div className="min-w-0">
                        <div className="text-slate-400 uppercase text-[7.5px]">
                          {isStaff ? 'Department' : 'Session'}
                        </div>
                        <div className="font-semibold text-slate-900 truncate">{card.departmentOrSession}</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-slate-400 uppercase text-[7.5px]">Status</div>
                        <div className="font-semibold text-emerald-800 truncate">{card.statusLabel}</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-slate-400 uppercase text-[7.5px]">
                          {isStaff ? 'Assigned' : 'Nationality'}
                        </div>
                        <div className="font-semibold text-slate-900 truncate">
                          {isStaff ? card.assignedClasses || card.secondaryLabel : card.nationalityOrLocation || card.secondaryLabel}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-slate-400 uppercase text-[7.5px]">Valid Thru</div>
                        <div className="font-mono font-semibold text-slate-900 truncate tabular-nums">
                          {card.validThru}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="bg-slate-50 border-t border-[#D4A017] px-3.5 py-1.5 flex items-center justify-between text-[8.5px]">
                  <span className="font-mono font-bold text-[#0F2557]">VERIFY: {card.verificationCode}</span>
                  <span className="text-slate-500">Issued: {card.issuedAt}</span>
                </div>
              </div>
            </div>

            {/* BACK PREVIEW */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 print:hidden">
                Back Side (Page 2 of PDF)
              </div>
              <div
                className="w-full rounded-xl overflow-hidden border border-slate-300 shadow-md bg-white flex flex-col justify-between"
                style={{ aspectRatio: '85.6 / 54' }}
              >
                <div>
                  <div className="bg-[#0A193E] py-2 px-3 text-center text-[9px] font-bold tracking-wider text-white">
                    OFFICIAL CREDENTIAL · PROPERTY OF SNCL ACADEMY
                  </div>
                  <div className="h-0.5 bg-[#D4A017]" />
                </div>

                <div className="flex-1 px-4 py-2.5 flex flex-col justify-between text-[9px] text-slate-700">
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900 text-[9px] tracking-wide">
                      HOLDER CONTACT &amp; VERIFICATION
                    </div>
                    <div className="truncate">
                      <span className="text-slate-400">Email:</span> {card.email}
                    </div>
                    <div className="truncate">
                      <span className="text-slate-400">Phone:</span> {card.phone || 'On File'}
                    </div>
                    <div className="truncate">
                      <span className="text-slate-400">{isStaff ? 'Position:' : 'Emergency:'}</span>{' '}
                      {isStaff ? card.subtitle : card.emergencyContact || 'Guardian on File'}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-1.5 space-y-0.5">
                    <div className="font-bold text-[#0F2557] text-[8.5px]">CONDITIONS OF ISSUE</div>
                    <p className="text-[8px] text-slate-500 leading-snug">
                      Non-transferable credential issued exclusively to an approved member of SNCL ACADEMY. Verify authenticity using the printed code on our official portal.
                    </p>
                  </div>

                  <div className="flex items-end justify-between gap-2 pt-1">
                    <div>
                      <div className="w-24 border-b border-slate-800 mb-0.5" />
                      <div className="text-[7.5px] font-bold text-slate-900">Authorized Registrar</div>
                    </div>
                    <div className="text-right text-[7.5px] text-slate-500 leading-tight">
                      <div>Riyadh: Al Olaya, KSA</div>
                      <div>Kano: Nassarawa GRA, NG</div>
                      <div className="font-mono text-slate-700">registrar@sncl.edu.ng</div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 border-t border-slate-200 px-4 py-1.5 flex flex-col items-center">
                  <svg
                    viewBox="0 0 180 18"
                    className="w-3/4 h-4 text-slate-900"
                    role="img"
                    aria-label="ID verification barcode"
                  >
                    {barcode.reduce<{ x: number; els: React.ReactNode[] }>(
                      (acc, bw, idx) => {
                        const width = bw * 1.45;
                        if (idx % 2 === 0) {
                          acc.els.push(
                            <rect key={idx} x={acc.x} y={0} width={width} height={18} fill="currentColor" />
                          );
                        }
                        acc.x += width + 1.1;
                        return acc;
                      },
                      { x: 4, els: [] }
                    ).els}
                  </svg>
                  <div className="font-mono text-[8px] text-slate-600 mt-0.5">
                    {card.idCode} | {card.verificationCode}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              {canUploadPhoto && userIdForPhotoUpload && (
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingPhoto
                    ? 'Uploading Photo...'
                    : activePhotoUrl
                      ? 'Replace Passport Photo'
                      : 'Upload Passport Photo (Required)'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                    className="sr-only"
                  />
                </label>
              )}
              {!activePhotoUrl && (
                <span className="text-[11px] text-amber-800">
                  No passport photograph attached yet (PNG/JPEG, max 2 MB).
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Preview
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloading}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {downloading ? 'Generating PDF...' : 'Download Plastic Card PDF'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
