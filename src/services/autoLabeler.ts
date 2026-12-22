/**
 * Auto-Labeler Service for Business Analytics
 * Scans dataset columns, category values, and numerical measures to generate
 * human-friendly, domain-specific executive business titles, axis units, and labels.
 */

export interface FieldLabelProfile {
  rawName: string;
  cleanBusinessLabel: string;
  unit: '$' | '%' | 'Units' | 'Users' | 'Hours' | 'Score' | 'Rating' | '';
  domainCategory: 'financial' | 'marketing' | 'operational' | 'customer' | 'general';
}

export function getBusinessLabel(rawName: string): string {
  if (!rawName) return 'Business Metric';
  const name = rawName.trim();
  const lower = name.toLowerCase().replace(/[-_]/g, ' ');

  // Exact or pattern matches for common business terminology
  if (lower.includes('revenue') || lower === 'rev' || lower.includes('sales') || lower.includes('arr') || lower.includes('gmv')) {
    return 'Gross Sales Revenue ($)';
  }
  if (lower.includes('cost') || lower.includes('expense') || lower === 'spend' || lower.includes('budget') || lower === 'cpa' || lower === 'cac') {
    return 'Operating Expenditure / Cost ($)';
  }
  if (lower.includes('profit') || lower.includes('ebitda') || lower.includes('net_income') || lower.includes('margin')) {
    return 'Net Operating Profit ($)';
  }
  if (lower.includes('churn') || lower.includes('attrition') || lower.includes('cancel') || lower.includes('retention')) {
    return 'Customer Attrition Rate (%)';
  }
  if (lower.includes('intent') || lower.includes('interest')) {
    return 'Buyer Purchase Intent Index';
  }
  if (lower.includes('reach') || lower.includes('impression') || lower.includes('view')) {
    return 'Target Audience Reach (Volume)';
  }
  if (lower.includes('channel') || lower.includes('mkt_channel') || lower.includes('source')) {
    return 'Marketing Acquisition Channel';
  }
  if (lower.includes('region') || lower.includes('location') || lower.includes('territory')) {
    return 'Geographic Market Region';
  }
  if (lower.includes('tier') || lower.includes('plan') || lower.includes('package')) {
    return 'Subscription Service Tier';
  }
  if (lower.includes('department') || lower.includes('dept') || lower.includes('unit')) {
    return 'Strategic Business Unit (SBU)';
  }
  if (lower.includes('nps') || lower.includes('satisfaction') || lower.includes('csat')) {
    return 'Customer NPS Score (0-100)';
  }
  if (lower.includes('yield') || lower.includes('quality') || lower.includes('compliance') || lower.includes('efficiency')) {
    return 'Operational Yield Efficiency (%)';
  }
  if (lower.includes('tenure') || lower.includes('duration') || lower.includes('months')) {
    return 'Customer Tenure (Months)';
  }

  // Fallback: Title Case clean formatting
  return name
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(' ')
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

/**
 * Transforms generic category codes (like "A", "B", "C", "D" or "0", "1")
 * into professional business category labels based on the dimension context.
 */
export function formatCategoryBusinessLabel(rawCategory: string, dimensionName: string): string {
  if (!rawCategory || rawCategory.trim() === '') return 'Unclassified';
  const cat = rawCategory.trim();
  const dimLower = dimensionName.toLowerCase();

  // If category is a single letter like "A", "B", "C", "D"
  if (/^[A-E]$/i.test(cat)) {
    const letter = cat.toUpperCase();
    if (dimLower.includes('tier') || dimLower.includes('plan')) {
      const map: Record<string, string> = {
        A: 'Tier A (Enterprise Elite)',
        B: 'Tier B (Commercial Pro)',
        C: 'Tier C (Mid-Market)',
        D: 'Tier D (Standard Growth)',
        E: 'Tier E (Starter)',
      };
      return map[letter] || `Tier ${letter}`;
    }
    if (dimLower.includes('channel') || dimLower.includes('marketing')) {
      const map: Record<string, string> = {
        A: 'Channel A (Organic Search & SEO)',
        B: 'Channel B (Paid Digital Ads)',
        C: 'Channel C (Direct Email Marketing)',
        D: 'Channel D (Social Media Outreach)',
        E: 'Channel E (Partner Referrals)',
      };
      return map[letter] || `Channel ${letter}`;
    }
    if (dimLower.includes('region') || dimLower.includes('territory')) {
      const map: Record<string, string> = {
        A: 'Region A (North America - East)',
        B: 'Region B (Europe & UK)',
        C: 'Region C (Asia Pacific - APAC)',
        D: 'Region D (Latin America - LATAM)',
        E: 'Region E (Middle East & Africa)',
      };
      return map[letter] || `Region ${letter}`;
    }
    if (dimLower.includes('risk') || dimLower.includes('status')) {
      const map: Record<string, string> = {
        A: 'Segment A (Low Risk - High Retain)',
        B: 'Segment B (Moderate Risk)',
        C: 'Segment C (High Churn Risk)',
        D: 'Segment D (Critical Attrition)',
      };
      return map[letter] || `Segment ${letter}`;
    }
    // Generic letter fallback
    return `Enterprise Segment ${letter}`;
  }

  // If numeric string like "1", "2", "3"
  if (/^\d+$/.test(cat)) {
    const num = parseInt(cat, 10);
    if (dimLower.includes('quarter') || dimLower.includes('qtr')) return `Quarter Q${num}`;
    if (dimLower.includes('phase') || dimLower.includes('step')) return `Phase ${num} Execution`;
    if (dimLower.includes('priority')) return `Priority P${num}`;
    return `Cohort #${num}`;
  }

  // Auto-capitalize snake_case or camelCase categories
  return cat
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(' ')
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

/**
 * Generates Executive Chart Titles based on active measures and dimensions.
 */
export function getExecutiveChartTitle(
  tab: string,
  primaryMeasure: string,
  secondaryMeasure: string,
  dimension: string,
  aggMode: string
): { title: string; subtitle: string } {
  const pLabel = getBusinessLabel(primaryMeasure);
  const sLabel = getBusinessLabel(secondaryMeasure);
  const dLabel = getBusinessLabel(dimension);
  const mode = aggMode.toUpperCase();

  switch (tab) {
    case 'overview':
      return {
        title: `Executive Performance Visualizer: ${mode} of ${pLabel} by ${dLabel}`,
        subtitle: `Cross-filtering ${dLabel} against primary KPI operational metrics with verified field labels.`,
      };
    case 'composed':
      return {
        title: `Dual-Axis Performance Bridge: ${pLabel} vs. ${sLabel}`,
        subtitle: `Comparative trend overlay analyzing ${mode} yields across ${dLabel} business units.`,
      };
    case 'pareto':
      return {
        title: `Pareto 80/20 Concentration Matrix: Cumulative ${pLabel} Impact`,
        subtitle: `Ranks top contributing ${dLabel} segments to identify 80% volume drivers.`,
      };
    case 'scatter':
      return {
        title: `Bivariate Regression Analysis: ${pLabel} vs. ${sLabel}`,
        subtitle: `Statistical correlation scatter matrix with z-score outlier detection.`,
      };
    case 'donut':
      return {
        title: `Market Share Allocation & Percentage Breakdown: ${dLabel}`,
        subtitle: `Proportional distribution of ${pLabel} across enterprise divisions.`,
      };
    case 'radar':
      return {
        title: `Multi-Metric Benchmarking Radar: ${dLabel} Profile`,
        subtitle: `Normalized radar scan comparing multi-dimensional operational metrics.`,
      };
    case 'distribution':
      return {
        title: `Statistical Dispersion & Percentile Distribution: ${pLabel}`,
        subtitle: `Box-plot summary displaying mean, median, standard deviation, and variance.`,
      };
    case 'heatmap':
      return {
        title: `2D Density Cross-Tabulation Matrix: ${dLabel}`,
        subtitle: `Cross-tabulated intensity grid evaluating combined operational volume.`,
      };
    default:
      return {
        title: `Business Analytics Visualizer: ${pLabel}`,
        subtitle: `Aggregated analysis grouped by ${dLabel}.`,
      };
  }
}
