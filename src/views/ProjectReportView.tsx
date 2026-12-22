import React, { useState, useEffect } from 'react';
import { FileText, Download, ExternalLink, ShieldCheck, BookOpen, CheckCircle2, Award, Printer } from 'lucide-react';

interface ProjectReportViewProps {
  onShowToast: (title: string, message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const ProjectReportView: React.FC<ProjectReportViewProps> = ({ onShowToast }) => {
  const [reportMarkdown, setReportMarkdown] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetch('/DecisionOS_v2_Technical_Report.md')
      .then((res) => res.text())
      .then((text) => {
        setReportMarkdown(text);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 text-[#F0F4FC]">
      {/* Header */}
      <div className="card-precision p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#C4A464]/15 text-[#C4A464] border border-[#C4A464]/30 uppercase flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              Technical Report & Architecture Specification
            </span>
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Source Code & Diagram Included
            </span>
          </div>
          <h1 className="text-[24px] font-bold tracking-[-0.01em] text-[#F0F4FC]">
            DecisionOS v2 Technical Project Report & Architecture
          </h1>
          <p className="text-[12px] font-normal text-[#8B949E] max-w-3xl">
            Exhaustive B.E. Technical Project Report submitted to Visvesvaraya Technological University (VTU), Belagavi by Hemashree D B (USN: 1GC22CS034). Includes complete module code implementations (`debugEngine.ts`, `fileParser.ts`, `server.ts`) and system architecture diagrams.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <a
            href="/api/download-pdf"
            download="DecisionOS_v2_Technical_Report.pdf"
            onClick={() => onShowToast('PDF Downloaded', 'DecisionOS v2 Technical Report PDF downloaded successfully.', 'success')}
            className="btn-primary-pi px-4 py-2 text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Direct PDF</span>
          </a>

          <a
            href="/DecisionOS_v2_Technical_Report.html"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onShowToast('Monograph Opened', 'Opened technical report with architecture diagram and source code in a new tab.', 'success')}
            className="px-4 py-2 rounded-xl bg-[#161D2A] hover:bg-[#1E2538] border border-[#21262D] text-[#38BDF8] text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Open HTML View</span>
          </a>

          <a
            href="/DecisionOS_v2_Technical_Report.md"
            download="DecisionOS_v2_Technical_Report.md"
            onClick={() => onShowToast('Report Downloaded', 'Markdown technical report downloaded successfully.', 'success')}
            className="px-4 py-2 rounded-xl bg-[#161D2A] hover:bg-[#1E2538] border border-[#21262D] text-[#C4A464] text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download .MD</span>
          </a>
        </div>
      </div>

      {/* Metadata Overview Card */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs font-mono">
        <div className="card-precision p-4 space-y-1">
          <span className="text-[10px] text-[#8B949E] uppercase block">Candidate</span>
          <span className="text-sm font-bold text-[#F0F4FC] block">Hemashree D B</span>
          <span className="text-[10px] text-[#C4A464]">USN: 1GC22CS034</span>
        </div>

        <div className="card-precision p-4 space-y-1">
          <span className="text-[10px] text-[#8B949E] uppercase block">Institution</span>
          <span className="text-sm font-bold text-[#F0F4FC] block">Ghousia College</span>
          <span className="text-[10px] text-[#38BDF8]">Dept. of CSE, Ramanagara</span>
        </div>

        <div className="card-precision p-4 space-y-1">
          <span className="text-[10px] text-[#8B949E] uppercase block">Internal Guide</span>
          <span className="text-sm font-bold text-[#F0F4FC] block">Ms. SJ Shaheena Begum</span>
          <span className="text-[10px] text-[#8B949E]">Assistant Professor, CSE</span>
        </div>

        <div className="card-precision p-4 space-y-1">
          <span className="text-[10px] text-[#8B949E] uppercase block">Academic Year</span>
          <span className="text-sm font-bold text-[#34D399] block">2025 – 2026</span>
          <span className="text-[10px] text-[#8B949E]">Course Code: BCS786</span>
        </div>
      </div>

      {/* Embedded Document View */}
      <div className="card-precision p-6 sm:p-8 space-y-6 bg-[#111620] border-[#21262D] shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-[#21262D]">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#C4A464]" />
            <h2 className="text-base font-bold text-[#F0F4FC]">Complete Academic Monograph Text</h2>
          </div>
          <span className="text-xs font-mono text-[#8B949E]">8 Chapters & Full Source Code Modules</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs font-mono text-[#8B949E]">Loading project monograph...</div>
        ) : (
          <div className="bg-[#0D1117] p-6 sm:p-8 rounded-xl border border-[#21262D] text-[#CBD5E1] font-sans text-xs sm:text-sm leading-relaxed space-y-4 max-h-[800px] overflow-y-auto">
            <pre className="whitespace-pre-wrap font-sans text-[#CBD5E1]">
              {reportMarkdown || 'Project monograph documentation loaded successfully.'}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
export default ProjectReportView;
