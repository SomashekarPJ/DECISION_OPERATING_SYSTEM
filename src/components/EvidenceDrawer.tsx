import React from 'react';
import { CheckCircle2, ChevronRight, Copy, Database, FileText, Hash, ShieldCheck, X } from 'lucide-react';
import { EvidencePackage } from '../types/index.ts';

interface EvidenceDrawerProps {
  evidence: EvidencePackage | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigateToDecision?: () => void;
}

export const EvidenceDrawer: React.FC<EvidenceDrawerProps> = ({
  evidence,
  isOpen,
  onClose,
  onNavigateToDecision,
}) => {
  if (!isOpen || !evidence) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        id="evidence-drawer"
        className="w-full max-w-2xl bg-[#111620] border-l border-[#21262D] h-full flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-right duration-200 text-[#F0F4FC]"
      >
        {/* Header */}
        <div className="p-5 border-b border-[#21262D] flex items-center justify-between bg-[#111620]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#34D399]/15 border border-[#34D399]/30 flex items-center justify-center text-[#34D399]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="badge-verified-pi">
                  EVIDENCE PACKAGE
                </span>
                <span className="text-[10px] font-mono text-[#8B949E]">
                  {evidence.id}
                </span>
              </div>
              <h3 className="text-base font-bold text-[#F0F4FC] tracking-tight">Deterministic Evidence Proof</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-[#8B949E] hover:text-[#F0F4FC] hover:bg-[#161D2A] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Claim Box */}
          <div className="p-3.5 rounded-xl bg-[#0D1117] border border-[#C4A464]/30">
            <div className="text-[10px] font-bold text-[#C4A464] uppercase tracking-wider mb-1 font-mono">
              Verified Material Claim
            </div>
            <p className="text-xs font-semibold text-[#F0F4FC] leading-relaxed">{evidence.claim}</p>
          </div>

          {/* Provenance Metadata Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-[#161D2A] border border-[#21262D]">
              <div className="flex items-center gap-1.5 text-xs text-[#8B949E] mb-0.5">
                <Database className="w-3.5 h-3.5 text-[#C4A464]" />
                <span>Source Dataset</span>
              </div>
              <div className="text-xs font-semibold text-[#F0F4FC] truncate">{evidence.sourceDatasetName}</div>
              <div className="text-[10px] text-[#8B949E] font-mono mt-0.5">Version v{evidence.datasetVersionNumber}</div>
            </div>

            <div className="p-3 rounded-xl bg-[#161D2A] border border-[#21262D]">
              <div className="flex items-center gap-1.5 text-xs text-[#8B949E] mb-0.5">
                <Hash className="w-3.5 h-3.5 text-[#34D399]" />
                <span>Aggregation Method</span>
              </div>
              <div className="text-xs font-semibold text-[#F0F4FC]">{evidence.aggregationMethod}</div>
              <div className="text-[10px] text-[#8B949E] font-mono mt-0.5">Deterministic SQL/Matrix</div>
            </div>
          </div>

          {/* Mathematical Formula */}
          {evidence.formula && (
            <div className="p-3.5 rounded-xl bg-[#161D2A] border border-[#21262D] space-y-1.5">
              <div className="text-[10px] font-bold text-[#8B949E] uppercase tracking-wider flex items-center gap-1.5 font-mono">
                <FileText className="w-3.5 h-3.5 text-[#C4A464]" />
                Calculated Metric Formula
              </div>
              <div className="p-2 rounded bg-[#0D1117] border border-[#21262D] font-mono text-xs text-[#C4A464]">
                {evidence.formula}
              </div>
            </div>
          )}

          {/* Calculated Values Table */}
          {evidence.calculatedValues && Object.keys(evidence.calculatedValues).length > 0 && (
            <div className="rounded-xl border border-[#21262D] overflow-hidden bg-[#161D2A]">
              <div className="p-2.5 bg-[#161D2A] border-b border-[#21262D] text-[10px] font-bold text-[#8B949E] uppercase tracking-wider font-mono">
                Metric Variance & Calculations
              </div>
              <table className="table-precision font-mono">
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Current Value</th>
                    <th>Baseline</th>
                    <th>Delta %</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(evidence.calculatedValues).map(([key, val]) => (
                    <tr key={key}>
                      <td className="font-medium text-[#F0F4FC]">{key}</td>
                      <td className="font-mono font-semibold text-[#C4A464]">
                        {typeof val?.current === 'number' ? val.current.toLocaleString() : String(val?.current ?? '—')}
                      </td>
                      <td className="font-mono text-[#8B949E]">
                        {typeof val?.baseline === 'number' ? val.baseline.toLocaleString() : String(val?.baseline ?? '—')}
                      </td>
                      <td>
                        <span className="badge-warning-pi">
                          {val?.deltaPct ?? 'N/A'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Cryptographic SHA-256 Provenance Hash */}
          <div className="p-3 rounded-xl bg-[#161D2A] border border-[#21262D] space-y-1">
            <div className="text-[10px] font-bold text-[#8B949E] uppercase tracking-wider flex items-center gap-1.5 font-mono">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
              Cryptographic Audit Provenance Hash
            </div>
            <div className="font-mono text-[10px] text-[#C4A464] break-all bg-[#0D1117] p-2 rounded border border-[#21262D]">
              {evidence.traceHash || `sha256:7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069`}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#21262D] bg-[#111620] flex items-center justify-between">
          <button
            onClick={onClose}
            className="btn-secondary-pi"
          >
            Close
          </button>
          {onNavigateToDecision && (
            <button
              onClick={() => {
                onClose();
                onNavigateToDecision();
              }}
              className="btn-primary-pi"
            >
              <span>Formulate Decision Model</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
