import React from 'react';
import { Printer, X, ShieldCheck } from 'lucide-react';
import type { CmsContent, OfficialDocument } from '../shared/types';
import { formatDateShort } from '../lib/api';

interface PrintableDocumentModalProps {
  document: OfficialDocument | null;
  blankApplicationForm?: boolean;
  cms: CmsContent;
  onClose: () => void;
}

export const PrintableDocumentModal: React.FC<PrintableDocumentModalProps> = ({
  document: doc,
  blankApplicationForm,
  cms,
  onClose,
}) => {
  if (!doc && !blankApplicationForm) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Official School Document Preview"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl my-8 overflow-hidden shadow-2xl">
        <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {blankApplicationForm ? 'Printable Admission Application Form (PDF)' : doc?.title}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Use Print / Save as PDF to save an official copy.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
              aria-label="Close document preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-8 sm:p-10 bg-white text-slate-900 space-y-6">
          {/* Official School Letterhead */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 border-b-2 border-blue-900">
            <div className="flex items-center gap-3.5">
              <img
                src="/assets/aistudio/SNCL_ACADEMY_LOGO_bc6aded6.png"
                alt="SNCL ACADEMY Logo"
                className="w-14 h-14 object-contain shrink-0"
              />
              <div>
                <h2 className="text-xl font-bold tracking-tight text-blue-950">{cms.schoolName}</h2>
                <p className="text-xs text-slate-600">{cms.documentTemplates.letterheadSubtitle}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Riyadh Office: {cms.offices.riyadh.email} · Kano Office: {cms.offices.kano.email}
                </p>
              </div>
            </div>
            {doc && (
              <div className="text-left sm:text-right font-mono text-xs text-slate-600 tabular-nums space-y-0.5">
                <div className="font-semibold text-slate-900">{doc.documentNumber}</div>
                <div>Verify Code: {doc.verificationCode}</div>
                <div>Issued: {formatDateShort(doc.issuedAt || doc.createdAt)}</div>
              </div>
            )}
          </div>

          {blankApplicationForm ? (
            <div className="space-y-6 text-sm">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Admission Application Form — {cms.currentSession} Academic Session
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Complete clearly in block letters and upload this signed form via the SNCL ACADEMY Admissions Portal. Registration Fee: ₦{cms.registrationFeeNgn.toLocaleString('en-NG')}.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {[
                  'Applicant Full Name',
                  'Date of Birth (DD/MM/YYYY)',
                  'Gender',
                  'Nationality',
                  'Intended Class Level (KG1–SSS3)',
                  'Previous School Attended',
                  'Applicant / Family Email',
                  'Primary Contact Phone',
                  'Parent / Guardian Full Name',
                  'Relationship to Applicant',
                  'Guardian Email & Phone',
                  'Emergency Contact Name & Phone',
                ].map((label) => (
                  <div key={label} className="border-b border-slate-300 pb-3 pt-1">
                    <div className="text-slate-500 font-medium">{label}</div>
                    <div className="h-5" />
                  </div>
                ))}
              </div>

              <div className="border-b border-slate-300 pb-4">
                <div className="text-xs text-slate-500 font-medium">Residential Address (Riyadh, Kano, or International)</div>
                <div className="h-8" />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-700 space-y-2">
                <p className="font-semibold text-slate-900">Guardian Declaration & Child Privacy Consent</p>
                <p>
                  I confirm that the information provided is accurate and consent to SNCL ACADEMY processing my child’s educational records strictly for admissions, tuition administration, and NERDC curriculum delivery. I understand that admission approval does not unlock the digital learning library until termly school tuition is verified by Finance.
                </p>
                <div className="grid grid-cols-2 gap-6 pt-6">
                  <div className="border-t border-slate-400 pt-1 text-slate-600">Guardian Signature</div>
                  <div className="border-t border-slate-400 pt-1 text-slate-600">Date</div>
                </div>
              </div>
            </div>
          ) : doc ? (
            <div className="space-y-6">
              <div className="space-y-1">
                <p className="text-xs font-medium text-purple-800">
                  {doc.documentType.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())} · Academic Session {doc.academicSession}
                </p>
                <h3 className="text-xl font-bold text-slate-900">{doc.title}</h3>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500">Student Full Name</div>
                  <div className="font-semibold text-slate-900 mt-1">{doc.studentName}</div>
                </div>
                <div>
                  <div className="text-slate-500">Student ID</div>
                  <div className="font-mono font-semibold text-slate-900 mt-1 tabular-nums">{doc.studentIdCode}</div>
                </div>
                <div>
                  <div className="text-slate-500">Class Level</div>
                  <div className="font-semibold text-slate-900 mt-1">{doc.classLevelId}</div>
                </div>
                <div>
                  <div className="text-slate-500">Document Status</div>
                  <div className="font-semibold text-emerald-700 mt-1 capitalize">{doc.status.replace(/_/g, ' ')}</div>
                </div>
              </div>

              <div className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                {doc.summaryText}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pt-8 border-t border-slate-200">
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-slate-900">{cms.documentTemplates.principalName}</div>
                  <div className="text-slate-600">{cms.documentTemplates.principalTitle}</div>
                  <div className="text-slate-500">Authorized Signatory · Approved by: {doc.approvedBy || 'SNCL Registry'}</div>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <ShieldCheck className="w-4 h-4 text-blue-800 shrink-0" />
                  <span className="font-mono tabular-nums">{doc.verificationCode}</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed pt-2">
                {cms.documentTemplates.footerDisclaimer}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
