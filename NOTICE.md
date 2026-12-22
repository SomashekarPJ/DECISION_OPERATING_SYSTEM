# Third-Party Software Notices (NOTICE)

DecisionOS v2 incorporates open-source libraries declared in `package.json`. Each package remains subject to its respective upstream license:

| Package | Version Range | Primary Role | Typical Upstream License |
| --- | --- | --- | --- |
| `react`, `react-dom` | `^19.0.1` | UI Component Runtime | MIT |
| `express` | `^4.21.2` | Backend HTTP API & Static Server | MIT |
| `@google/genai` | `^2.4.0` | Server-side Gemini Interactions SDK | Apache-2.0 |
| `apache-arrow` | `^21.2.0` | Columnar Data Primitives | Apache-2.0 |
| `recharts` | `^3.10.1` | Analytical Charts | MIT |
| `papaparse` | `^5.7.0` | Client CSV Parsing | MIT |
| `xlsx` | `^0.18.5` | Client Excel Workbook Parsing | Apache-2.0 |
| `jspdf` | `^4.2.1` | Client PDF Decision Report Generation | MIT |
| `pdfkit` | `^0.20.2` | Server/Utility PDF Generation | MIT |
| `jszip` | `^3.10.2` | ZIP Audit Bundle Packaging | MIT OR GPL-3.0-or-later |
| `lucide-react` | `^0.546.0` | UI Iconography | ISC |
| `motion` | `^12.23.24` | UI Motion Transitions | MIT |
| `react-markdown` | `^10.1.0` | Safe Markdown Rendering | MIT |
| `three` | `^0.186.1` | Optional 3D Visualization Support | MIT |
| `canvas-confetti` | `^1.9.4` | Approval Feedback Animation | ISC |
| `dotenv`, `clsx`, `tailwind-merge` | Various | Configuration & CSS Class Composition | BSD-2-Clause / MIT |
| `tailwindcss`, `@tailwindcss/vite`, `vite`, `typescript`, `tsx`, `esbuild`, `autoprefixer` | Build / Dev | Toolchain & Bundling | MIT / Apache-2.0 |

*Note:* Groq inference (`https://api.groq.com/openai/v1/chat/completions`) and Google Gemini Interactions (`@google/genai`) are invoked strictly server-side using environment credentials configured by the deployment operator.
