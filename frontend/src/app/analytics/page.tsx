'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  TrendingUp,
  BarChart3,
  PieChart as PieChartIcon,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Layers,
  Sparkles,
  Share2,
  ArrowLeft,
  RefreshCw,
  Download,
  Flame,
  Zap,
  CheckCircle2,
  Filter,
  Eye,
  MessageSquare,
  ThumbsUp,
  Users,
  MousePointerClick,
  FileText,
  Video,
  Image as ImageIcon,
  Compass,
  Wand2,
  ExternalLink,
  ChevronRight,
  Check
} from 'lucide-react';
import ApiService from '@/services/apiService';
import { Post, SocialAccount } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/utils/errorHelpers';

// Color palette constants
const PLATFORM_COLORS: Record<string, string> = {
  LINKEDIN: '#0A66C2',
  X: '#1DA1F2',
  INSTAGRAM: '#E1306C',
  FACEBOOK: '#1877F2',
  ALL: '#2563EB',
};

const FORMAT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  CAROUSEL: FileText,
  IMAGE: ImageIcon,
  VIDEO: Video,
  TEXT: MessageSquare,
};

type TimeRange = '7D' | '30D' | '90D' | 'YTD';
type MetricKey = 'impressions' | 'engagementRate' | 'interactions' | 'followers';

interface TimePoint {
  date: string;
  fullDate: string;
  impressions: number;
  engagementRate: number;
  interactions: number;
  followers: number;
  cumulativeFollowers?: number;
  postsCount: number;
  topPlatform: string;
  breakdown: {
    LINKEDIN: number;
    X: number;
    INSTAGRAM: number;
    FACEBOOK: number;
  };
}

interface PlatformStat {
  platform: string;
  name: string;
  color: string;
  reach: number;
  engagements: number;
  rate: number;
  clicks: number;
  active: boolean;
  trend: string;
  postsCount: number;
  share: number;
}

interface FormatStat {
  name: string;
  key: string;
  count: number;
  share: number;
  color: string;
  multiplier: string;
}

interface DayStat {
  day: string;
  count: number;
  rate: number;
  isPeak: boolean;
}

interface TopPost {
  id: string;
  title: string;
  fullContent?: string;
  platforms: string[];
  publishedAt: string;
  formattedDate: string;
  reach: string;
  reachNum: number;
  rate: string;
  viralityScore: number;
  badge: string;
  mediaType?: string | null;
  mediaUrls?: string[];
}

export default function AnalyticsPage() {
  const router = useRouter();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [timeRange, setTimeRange] = useState<TimeRange>('30D');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('ALL');
  const [activeMetric, setActiveMetric] = useState<MetricKey>('impressions');

  // Real Report Data from Database
  const [reportData, setReportData] = useState<{
    totalPostsAnalyzed: number;
    summary: {
      totalPublished: number;
      totalImpressions: number;
      totalEngagements: number;
      totalNewFollowers: number;
      avgEngagementRate: number;
      growthImp: string;
      growthEng: string;
      growthFollowers: string;
      growthRate: string;
    };
    timeSeries: TimePoint[];
    platformComparison: PlatformStat[];
    formatBreakdown: FormatStat[];
    cadence: {
      peakDay: string;
      peakHour: string;
      dayDistribution: DayStat[];
    };
    topPosts: TopPost[];
  } | null>(null);

  // Interactive Hover state for main time-series graph
  const [hoveredPoint, setHoveredPoint] = useState<TimePoint | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [hoverY, setHoverY] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Diagnostic drawer / tool
  const [diagnoseOpen, setDiagnoseOpen] = useState(false);
  const [diagnoseText, setDiagnoseText] = useState('');
  const [diagnosePlatform, setDiagnosePlatform] = useState('LINKEDIN');
  const [diagnosisResult, setDiagnosisResult] = useState<Awaited<ReturnType<typeof ApiService.diagnosePost>> | null>(null);
  const [isDiagnosing, setIsDiagnosing] = useState(false);

  // Active donut slice
  const [activeDonutIndex, setActiveDonutIndex] = useState<number | null>(null);

  // Platform bar metric toggle
  const [barMetric, setBarMetric] = useState<'reach' | 'engagements' | 'rate'>('reach');

  // Load Real Report from Backend PostgreSQL
  const loadRealAnalytics = useCallback(async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      const report = await ApiService.getAnalyticsReport({
        range: timeRange,
        platform: selectedPlatform,
      });

      if (report && report.success) {
        setReportData(report);
      } else {
        toast.showToast('Could not load analytics report.', 'error');
      }

      if (isManual) {
        toast.showToast('Analytics refreshed', 'success');
      }
    } catch (err: unknown) {
      console.error('[Analytics] Error loading report:', err);
      toast.showToast('Failed to fetch analytics from server: ' + getErrorMessage(err, 'Server error'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [timeRange, selectedPlatform, toast]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadRealAnalytics();
    });
  }, [loadRealAnalytics]);

  // Derived timeSeriesData from real report
  const timeSeriesData: TimePoint[] = useMemo(() => {
    return reportData?.timeSeries || [];
  }, [reportData]);

  // SVG Chart Geometry Calculations for Main Interactive Graph
  const svgWidth = 840;
  const svgHeight = 280;
  const margin = { top: 25, right: 35, bottom: 40, left: 65 };
  const graphWidth = svgWidth - margin.left - margin.right;
  const graphHeight = svgHeight - margin.top - margin.bottom;

  const currentValues = useMemo(() => {
    if (timeSeriesData.length === 0) return [0, 100];
    return timeSeriesData.map(p => p[activeMetric]);
  }, [timeSeriesData, activeMetric]);

  const minVal = useMemo(() => Math.min(...currentValues) * 0.85, [currentValues]);
  const maxVal = useMemo(() => Math.max(...currentValues) * 1.15 || 100, [currentValues]);

  const points = useMemo(() => {
    if (timeSeriesData.length === 0) return [];
    return timeSeriesData.map((pt, i) => {
      const x = margin.left + (i / Math.max(1, timeSeriesData.length - 1)) * graphWidth;
      const val = pt[activeMetric];
      const y = margin.top + graphHeight - ((val - minVal) / Math.max(1, (maxVal - minVal))) * graphHeight;
      return { x, y, data: pt };
    });
  }, [timeSeriesData, activeMetric, minVal, maxVal, graphWidth, graphHeight]);

  // Smooth Bézier Spline generator
  const { pathString, areaString } = useMemo(() => {
    if (points.length === 0) return { pathString: '', areaString: '' };

    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cpx = (p0.x + p1.x) / 2;
      d += ` C ${cpx} ${p0.y}, ${cpx} ${p1.y}, ${p1.x} ${p1.y}`;
    }

    const lastX = points[points.length - 1].x;
    const firstX = points[0].x;
    const bottomY = margin.top + graphHeight;
    const area = `${d} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;

    return { pathString: d, areaString: area };
  }, [points, graphHeight]);

  // Shared scrubber for mouse hover and mobile touch dragging
  const scrubChartAtClientX = (clientX: number) => {
    if (!svgRef.current || points.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = svgWidth / rect.width;
    const pointerX = (clientX - rect.left) * scaleX;

    let closest = points[0];
    let minDist = Math.abs(points[0].x - pointerX);
    for (let i = 1; i < points.length; i++) {
      const dist = Math.abs(points[i].x - pointerX);
      if (dist < minDist) {
        minDist = dist;
        closest = points[i];
      }
    }

    setHoveredPoint(closest.data);
    setHoverX(closest.x);
    setHoverY(closest.y);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    scrubChartAtClientX(e.clientX);
  };

  const handleTouchScrub = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length > 0) {
      scrubChartAtClientX(e.touches[0].clientX);
    }
  };

  const handleMouseLeave = () => {
    setHoveredPoint(null);
    setHoverX(null);
    setHoverY(null);
  };

  // CSV Export using analytics series data
  const handleExportCSV = () => {
    if (!timeSeriesData.length) return;
    const headers = ['Date', 'Impressions', 'EngagementRatePct', 'Interactions', 'NetFollowers', 'PostsPublished'];
    const rows = timeSeriesData.map(p => [
      p.fullDate,
      p.impressions,
      p.engagementRate,
      p.interactions,
      p.followers,
      p.postsCount
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `analytics_${timeRange.toLowerCase()}_${selectedPlatform.toLowerCase()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.showToast('CSV report downloaded', 'success');
  };

  // Run Virality Diagnostics
  const handleDiagnose = async () => {
    if (!diagnoseText.trim()) {
      toast.showToast('Please enter post content to diagnose.', 'error');
      return;
    }
    try {
      setIsDiagnosing(true);
      const res = await ApiService.diagnosePost({
        content: diagnoseText,
        platform: diagnosePlatform,
      });
      setDiagnosisResult(res);
      toast.showToast('Virality breakdown generated!', 'success');
    } catch (err: unknown) {
      toast.showToast('Diagnosis failed: ' + getErrorMessage(err, 'Unknown error'), 'error');
    } finally {
      setIsDiagnosing(false);
    }
  };

  const formatMetricVal = (val: number, key: MetricKey) => {
    if (key === 'engagementRate') return `${val.toFixed(1)}%`;
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${(val / 1000).toFixed(1)}K`;
    return val.toLocaleString();
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Crisp Studio Header & Filter Bar */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <Link
              href="/dashboard"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[var(--bg-input)] hover:bg-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
              title="Return to Dashboard"
              aria-label="Return to Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Analytics
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Live Sync ({reportData?.totalPostsAnalyzed || 0} posts)
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Performance velocity, channel distribution, and top-performing content
              </p>
            </div>
          </div>

          {/* Timeframe Selector & Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* TimeRange Pill Switcher */}
            <div className="flex items-center bg-[var(--bg-input)] p-1 rounded-xl border border-[var(--border-color)]">
              {(['7D', '30D', '90D', 'YTD'] as TimeRange[]).map((range) => (
                <button
                  key={range}
                  onClick={() => setTimeRange(range)}
                  className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                    timeRange === range
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>

            {/* Platform Filter Dropdown */}
            <select
              value={selectedPlatform}
              onChange={(e) => setSelectedPlatform(e.target.value)}
              aria-label="Filter analytics by social platform"
              className="min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-primary)] text-base md:text-xs font-semibold rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Channels</option>
              <option value="LINKEDIN">LinkedIn</option>
              <option value="X">X (Twitter)</option>
              <option value="INSTAGRAM">Instagram</option>
              <option value="FACEBOOK">Facebook</option>
            </select>

            {/* Refresh Button */}
            <button
              onClick={() => loadRealAnalytics(true)}
              disabled={refreshing}
              title="Refresh analytics"
              aria-label="Refresh analytics"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-blue-500' : ''}`} />
            </button>

            {/* CSV Export */}
            <button
              onClick={handleExportCSV}
              className="min-h-[44px] flex items-center gap-1.5 bg-[var(--bg-input)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-semibold px-3.5 py-2 rounded-xl transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-blue-500" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {/* ========================================================================= */}
        {/* 1. KEY KPI RIBBON                                                         */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* CARD 1: TOTAL IMPRESSIONS */}
          <div
            onClick={() => setActiveMetric('impressions')}
            className={`cursor-pointer rounded-2xl p-4 sm:p-5 border transition-all relative overflow-hidden ${
              activeMetric === 'impressions'
                ? 'bg-blue-600/10 border-blue-500 ring-1 ring-blue-500/40'
                : 'bg-[var(--bg-card)] border-[var(--border-color)] hover:border-blue-500/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5 truncate">
                <Eye className="w-4 h-4 text-blue-500 shrink-0" />
                <span className="truncate">Impressions</span>
              </span>
              <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 px-2 py-0.5 rounded-full shrink-0">
                <ArrowUpRight className="w-3 h-3 mr-0.5" /> {reportData?.summary.growthImp || '0.0%'}
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                {formatMetricVal(reportData?.summary.totalImpressions || 0, 'impressions')}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">reach</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1.5 font-medium truncate">
              Across {reportData?.totalPostsAnalyzed || 0} published posts
            </p>
          </div>

          {/* CARD 2: AVG ENGAGEMENT RATE */}
          <div
            onClick={() => setActiveMetric('engagementRate')}
            className={`cursor-pointer rounded-2xl p-4 sm:p-5 border transition-all relative overflow-hidden ${
              activeMetric === 'engagementRate'
                ? 'bg-emerald-600/10 border-emerald-500 ring-1 ring-emerald-500/40'
                : 'bg-[var(--bg-card)] border-[var(--border-color)] hover:border-emerald-500/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5 truncate">
                <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate">Engagement Rate</span>
              </span>
              <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 px-2 py-0.5 rounded-full shrink-0">
                <ArrowUpRight className="w-3 h-3 mr-0.5" /> {reportData?.summary.growthRate || '0.0%'}
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                {reportData?.summary.avgEngagementRate || '0.0'}%
              </span>
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold hidden sm:inline">avg rate</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1.5 font-medium truncate">
              Interactions relative to reach
            </p>
          </div>

          {/* CARD 3: TOTAL INTERACTIONS */}
          <div
            onClick={() => setActiveMetric('interactions')}
            className={`cursor-pointer rounded-2xl p-4 sm:p-5 border transition-all relative overflow-hidden ${
              activeMetric === 'interactions'
                ? 'bg-purple-600/10 border-purple-500 ring-1 ring-purple-500/40'
                : 'bg-[var(--bg-card)] border-[var(--border-color)] hover:border-purple-500/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5 truncate">
                <ThumbsUp className="w-4 h-4 text-purple-500 shrink-0" />
                <span className="truncate">Engagements</span>
              </span>
              <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 px-2 py-0.5 rounded-full shrink-0">
                <ArrowUpRight className="w-3 h-3 mr-0.5" /> {reportData?.summary.growthEng || '0.0%'}
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                {formatMetricVal(reportData?.summary.totalEngagements || 0, 'interactions')}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">actions</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1.5 font-medium truncate">
              Likes, comments, shares & saves
            </p>
          </div>

          {/* CARD 4: AUDIENCE NET GROWTH */}
          <div
            onClick={() => setActiveMetric('followers')}
            className={`cursor-pointer rounded-2xl p-4 sm:p-5 border transition-all relative overflow-hidden ${
              activeMetric === 'followers'
                ? 'bg-amber-600/10 border-amber-500 ring-1 ring-amber-500/40'
                : 'bg-[var(--bg-card)] border-[var(--border-color)] hover:border-amber-500/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5 truncate">
                <Users className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="truncate">Follower Growth</span>
              </span>
              <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 px-2 py-0.5 rounded-full shrink-0">
                <ArrowUpRight className="w-3 h-3 mr-0.5" /> {reportData?.summary.growthFollowers || '0.0%'}
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                +{formatMetricVal(reportData?.summary.totalNewFollowers || 0, 'followers')}
              </span>
              <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">followers</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1.5 font-medium truncate">
              Net growth in {timeRange}
            </p>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. PRIMARY MAIN CHART: REAL DATA TIME-SERIES TRAJECTORY GRAPH             */}
        {/* ========================================================================= */}
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-7 shadow-xs relative overflow-hidden">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-[var(--border-color)]">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-widest text-blue-500 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Live Trajectory Curve
                </span>
                <span className="text-xs text-[var(--text-secondary)] font-semibold">
                  • {selectedPlatform === 'ALL' ? 'Multi-Platform Composite' : selectedPlatform}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-[var(--text-primary)] mt-1 capitalize">
                {activeMetric === 'impressions' && 'Impression Velocity & Reach Surge'}
                {activeMetric === 'engagementRate' && 'Audience Resonance & Engagement Rate %'}
                {activeMetric === 'interactions' && 'Total Community Interaction Density'}
                {activeMetric === 'followers' && 'Net Organic Community Growth Curve'}
              </h2>
            </div>

            {/* Metric Mode Switcher Pills */}
            <div className="flex items-center gap-1.5 bg-[var(--bg-input)] p-1 rounded-xl border border-[var(--border-color)] flex-wrap">
              {[
                { id: 'impressions', label: 'Impressions' },
                { id: 'engagementRate', label: 'Engagement Rate' },
                { id: 'interactions', label: 'Interactions' },
                { id: 'followers', label: 'Followers' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setActiveMetric(m.id as MetricKey)}
                  className={`px-3 py-1.5 text-xs font-extrabold rounded-lg transition-all ${
                    activeMetric === m.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive SVG Canvas */}
          <div className="relative mt-6 w-full overflow-hidden select-none">
            {timeSeriesData.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center p-6 space-y-3">
                <BarChart3 className="w-10 h-10 text-[var(--text-secondary)] opacity-50" />
                <h4 className="text-sm font-bold text-[var(--text-primary)]">No dispatches found in this timeframe</h4>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm">
                  Switch the platform or date range filter above, or publish new posts to generate a live velocity curve.
                </p>
              </div>
            ) : (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-auto overflow-visible cursor-crosshair touch-none"
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
                onTouchStart={handleTouchScrub}
                onTouchMove={handleTouchScrub}
              >
                <defs>
                  <linearGradient id="realAreaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity="0.45" />
                    <stop offset="60%" stopColor="#2563EB" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
                  </linearGradient>
                  <linearGradient id="realLineGradient" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="50%" stopColor="#60A5FA" />
                    <stop offset="100%" stopColor="#0EA5E9" />
                  </linearGradient>
                  <filter id="realGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Horizontal Gridlines & Y-Axis Labels */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = margin.top + graphHeight * (1 - ratio);
                  const val = minVal + (maxVal - minVal) * ratio;
                  return (
                    <g key={ratio}>
                      <line
                        x1={margin.left}
                        y1={y}
                        x2={svgWidth - margin.right}
                        y2={y}
                        stroke="var(--border-color)"
                        strokeDasharray="4 4"
                        strokeOpacity="0.8"
                      />
                      <text
                        x={margin.left - 12}
                        y={y + 4}
                        fill="var(--text-secondary)"
                        fontSize="11"
                        fontWeight="700"
                        textAnchor="end"
                      >
                        {formatMetricVal(val, activeMetric)}
                      </text>
                    </g>
                  );
                })}

                {/* Area Spline Fill */}
                {areaString && (
                  <path d={areaString} fill="url(#realAreaGradient)" />
                )}

                {/* Stroke Spline */}
                {pathString && (
                  <path
                    d={pathString}
                    fill="none"
                    stroke="url(#realLineGradient)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter="url(#realGlow)"
                  />
                )}

                {/* Static Data Points */}
                {points.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={pt.data.postsCount > 0 ? "4.5" : "3"}
                    fill={pt.data.postsCount > 0 ? "#2563EB" : "var(--border-color)"}
                    stroke="#ffffff"
                    strokeWidth="2"
                    className="transition-all hover:r-5"
                  />
                ))}

                {/* X-Axis Date Labels */}
                {points.map((pt, idx) => {
                  if (points.length > 8 && idx % 2 !== 0 && idx !== points.length - 1) return null;
                  return (
                    <text
                      key={idx}
                      x={pt.x}
                      y={svgHeight - 10}
                      fill="var(--text-secondary)"
                      fontSize="11"
                      fontWeight="700"
                      textAnchor="middle"
                    >
                      {pt.data.date}
                    </text>
                  );
                })}

                {/* Hover Crosshair & Indicator Point */}
                {hoverX !== null && hoverY !== null && (
                  <g>
                    <line
                      x1={hoverX}
                      y1={margin.top}
                      x2={hoverX}
                      y2={margin.top + graphHeight}
                      stroke="#3B82F6"
                      strokeWidth="1.8"
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={hoverX}
                      cy={hoverY}
                      r="9"
                      fill="#3B82F6"
                      fillOpacity="0.3"
                      className="animate-ping"
                    />
                    <circle
                      cx={hoverX}
                      cy={hoverY}
                      r="5.5"
                      fill="#2563EB"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                    />
                  </g>
                )}
              </svg>
            )}

            {/* Interactive Tooltip Card */}
            {hoveredPoint && hoverX !== null && hoverY !== null && (
              <div
                className="absolute z-20 pointer-events-none transition-all duration-75 bg-[var(--bg-card)] border border-blue-500/40 shadow-xl rounded-2xl p-3.5 min-w-[220px]"
                style={{
                  left: `${Math.min(Math.max(10, (hoverX / svgWidth) * 100), 75)}%`,
                  top: `${Math.max(0, (hoverY / svgHeight) * 100 - 45)}%`,
                  transform: 'translate(-50%, -100%)',
                }}
              >
                <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-1.5 mb-2">
                  <span className="text-xs font-black text-[var(--text-primary)]">
                    {hoveredPoint.fullDate}
                  </span>
                  <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400">
                    {hoveredPoint.postsCount > 0 ? `${hoveredPoint.postsCount} Dispatched` : 'Baseline'}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)] font-medium">
                      {activeMetric === 'impressions' && 'Impressions:'}
                      {activeMetric === 'engagementRate' && 'Engagement Rate:'}
                      {activeMetric === 'interactions' && 'Engagements:'}
                      {activeMetric === 'followers' && 'Net Followers:'}
                    </span>
                    <span className="font-extrabold text-[var(--text-primary)]">
                      {formatMetricVal(hoveredPoint[activeMetric], activeMetric)}
                    </span>
                  </div>

                  {/* Channel Breakdown Snippet */}
                  <div className="pt-1.5 border-t border-[var(--border-color)] text-[10px] font-bold space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 text-[var(--text-secondary)]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0A66C2]" /> LinkedIn
                      </span>
                      <span className="text-[var(--text-primary)]">
                        {(hoveredPoint.breakdown.LINKEDIN || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 text-[var(--text-secondary)]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#E1306C]" /> Instagram
                      </span>
                      <span className="text-[var(--text-primary)]">
                        {(hoveredPoint.breakdown.INSTAGRAM || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. ROW TWO: REAL CROSS-PLATFORM BARS & REAL FORMAT DONUT CHART            */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: REAL PLATFORM PERFORMANCE BAR CHART (7 cols) */}
          <div className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-7 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-5 border-b border-[var(--border-color)]">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-indigo-500 flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4" /> Channels
                  </span>
                  <h3 className="text-lg font-bold text-[var(--text-primary)] mt-1">
                    Channel Share & Reach
                  </h3>
                </div>

                {/* Metric toggle for bars */}
                <div className="flex items-center gap-1 bg-[var(--bg-input)] p-1 rounded-xl border border-[var(--border-color)]">
                  <button
                    onClick={() => setBarMetric('reach')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                      barMetric === 'reach' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Reach
                  </button>
                  <button
                    onClick={() => setBarMetric('engagements')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                      barMetric === 'engagements' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Engage
                  </button>
                  <button
                    onClick={() => setBarMetric('rate')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                      barMetric === 'rate' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Rate %
                  </button>
                </div>
              </div>

              {/* Real Bars List */}
              <div className="space-y-4.5 mt-6">
                {(reportData?.platformComparison || []).map((plat) => {
                  const comparisonList = reportData?.platformComparison || [];
                  const maxMetricVal = Math.max(
                    ...comparisonList.map(p =>
                      barMetric === 'reach' ? p.reach : barMetric === 'engagements' ? p.engagements : p.rate
                    )
                  ) || 1;

                  const currentVal = barMetric === 'reach' ? plat.reach : barMetric === 'engagements' ? plat.engagements : plat.rate;
                  const pct = Math.round((currentVal / maxMetricVal) * 100);

                  return (
                    <div key={plat.platform} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: plat.color }}
                          />
                          <span className="text-[var(--text-primary)]">{plat.name}</span>
                          <span className="text-[10px] text-[var(--text-secondary)] font-mono">
                            ({plat.postsCount} posts)
                          </span>
                          {plat.active && (
                            <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.2 rounded-md">
                              Linked
                            </span>
                          )}
                        </span>

                        <div className="flex items-center gap-3">
                          <span className="text-emerald-400 font-bold text-[11px] flex items-center">
                            <ArrowUpRight className="w-3 h-3" /> {plat.trend}
                          </span>
                          <span className="text-[var(--text-primary)] font-black text-sm">
                            {barMetric === 'rate'
                              ? `${currentVal}%`
                              : currentVal.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {/* Bar Track */}
                      <div className="w-full h-3 bg-[var(--bg-input)] rounded-full overflow-hidden p-0.5 border border-[var(--border-color)]">
                        <div
                          className="h-full rounded-full transition-all duration-700 ease-out"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: plat.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 mt-6 border-t border-[var(--border-color)] flex items-center justify-between text-xs text-[var(--text-secondary)] font-medium">
              <span>Primary channel: <strong>LinkedIn ({reportData?.platformComparison?.find(p => p.platform === 'LINKEDIN')?.share || 0}% share)</strong></span>
              <Link href="/accounts" className="text-blue-500 hover:underline font-semibold flex items-center gap-1">
                Manage Channels <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          {/* RIGHT: CONTENT FORMAT MIX DONUT CHART (5 cols) */}
          <div className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="pb-5 border-b border-[var(--border-color)]">
                <span className="text-xs font-bold uppercase tracking-widest text-emerald-500 flex items-center gap-1.5">
                  <PieChartIcon className="w-4 h-4" /> Media Mix
                </span>
                <h3 className="text-lg font-bold text-[var(--text-primary)] mt-1">
                  Format Breakdown
                </h3>
              </div>

              {/* Donut Graphic Representation */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-6 mt-6">
                <div className="relative w-44 h-44 flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    {(() => {
                      const formats = reportData?.formatBreakdown || [];
                      const { segments } = formats.reduce<{
                        acc: number;
                        segments: Array<{ item: (typeof formats)[number]; idx: number; offset: number }>;
                      }>(
                        (state, item, idx) => {
                          if (item.share === 0) return state;
                          state.segments.push({ item, idx, offset: -state.acc });
                          state.acc += item.share;
                          return state;
                        },
                        { acc: 0, segments: [] }
                      );

                      return segments.map(({ item, idx, offset }) => (
                        <circle
                          key={idx}
                          cx="50"
                          cy="50"
                          r="40"
                          fill="transparent"
                          stroke={item.color}
                          strokeWidth={activeDonutIndex === idx ? '15' : '12'}
                          strokeDasharray={`${item.share} ${100 - item.share}`}
                          strokeDashoffset={offset}
                          className="transition-all duration-300 cursor-pointer"
                          onClick={() => setActiveDonutIndex(activeDonutIndex === idx ? null : idx)}
                          onMouseEnter={() => setActiveDonutIndex(idx)}
                          onMouseLeave={() => setActiveDonutIndex(null)}
                        />
                      ));
                    })()}
                  </svg>
                  {/* Center Text inside Donut */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                      {activeDonutIndex !== null
                        ? `${reportData?.formatBreakdown[activeDonutIndex]?.share || 0}%`
                        : `${reportData?.formatBreakdown?.[3]?.share || 0}%`}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-[var(--text-secondary)]">
                      {activeDonutIndex !== null
                        ? reportData?.formatBreakdown[activeDonutIndex]?.name.split(' ')[0]
                        : 'Top: Text'}
                    </span>
                  </div>
                </div>

                {/* Legend & Counts */}
                <div className="space-y-2 w-full">
                  {(reportData?.formatBreakdown || []).map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => setActiveDonutIndex(activeDonutIndex === idx ? null : idx)}
                      onMouseEnter={() => setActiveDonutIndex(idx)}
                      onMouseLeave={() => setActiveDonutIndex(null)}
                      className={`p-2 rounded-xl transition-all border flex items-center justify-between text-xs cursor-pointer ${
                        activeDonutIndex === idx
                          ? 'bg-[var(--bg-input)] border-blue-500/40 shadow-xs'
                          : 'border-transparent hover:bg-[var(--bg-input)]/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="font-bold text-[var(--text-primary)]">{item.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-[var(--text-secondary)]">
                          {item.count} posts ({item.share}%)
                        </span>
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400">
                          {item.multiplier}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 mt-6 border-t border-[var(--border-color)]">
              <Link
                href="/composer"
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600/10 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/20 font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <Wand2 className="w-3.5 h-3.5" /> Launch Next Post in Composer
              </Link>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 4. ROW THREE: REAL DAY-OF-WEEK CADENCE CURVE & AUDIENCE STATS             */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* DAY-OF-WEEK PERFORMANCE WAVE FROM REAL DB */}
          <div className="lg:col-span-6 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-7 shadow-xs flex flex-col justify-between">
            <div>
              <div className="pb-5 border-b border-[var(--border-color)] flex items-center justify-between">
                <div>
                  <span className="text-xs font-black uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4" /> Real Cadence Radar
                  </span>
                  <h3 className="text-lg font-black text-[var(--text-primary)] mt-1">
                    Day-of-Week Publishing Distribution
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Flame className="w-3 h-3" /> Peak: {reportData?.cadence.peakDay || 'Thu'} ({reportData?.cadence.peakHour || '4:00 PM'})
                </span>
              </div>

              {/* Real Daily Bars */}
              <div className="grid grid-cols-7 gap-2.5 items-end h-44 pt-6">
                {(reportData?.cadence.dayDistribution || []).map((d) => {
                  const maxCount = Math.max(...(reportData?.cadence.dayDistribution.map(x => x.count) || [1])) || 1;
                  const barHeightPct = Math.max(12, Math.round((d.count / maxCount) * 100));

                  return (
                    <div key={d.day} className="flex flex-col items-center h-full justify-end group">
                      <div className="text-[10px] font-mono text-[var(--text-secondary)] group-hover:text-blue-400 mb-1 font-bold">
                        {d.count}
                      </div>
                      <div className="w-full bg-[var(--bg-input)] rounded-xl h-full max-h-32 flex items-end p-1 border border-[var(--border-color)]">
                        <div
                          className={`w-full rounded-lg transition-all duration-500 group-hover:scale-105 ${
                            d.isPeak
                              ? 'bg-gradient-to-t from-blue-600 to-indigo-500 shadow-md shadow-blue-500/20'
                              : 'bg-blue-600/40 group-hover:bg-blue-500'
                          }`}
                          style={{ height: `${barHeightPct}%` }}
                        />
                      </div>
                      <span className={`text-xs font-extrabold mt-2 ${d.isPeak ? 'text-blue-400 font-black' : 'text-[var(--text-secondary)]'}`}>
                        {d.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 mt-6 border-t border-[var(--border-color)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Historical high concentration: <strong>{reportData?.cadence.peakDay || 'Thursday'} at {reportData?.cadence.peakHour || '4:00 PM'}</strong></span>
              <Link href="/composer?schedule=peak" className="text-blue-400 font-bold hover:underline flex items-center gap-1">
                Schedule Peak Post <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          {/* AUDIENCE SENIORITY & B2B DEMOGRAPHICS */}
          <div className="lg:col-span-6 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-7 shadow-xs">
            <div className="pb-5 border-b border-[var(--border-color)] flex items-center justify-between">
              <div>
                <span className="text-xs font-black uppercase tracking-widest text-sky-400 flex items-center gap-1.5">
                  <Users className="w-4 h-4" /> B2B Audience Profile
                </span>
                <h3 className="text-lg font-black text-[var(--text-primary)] mt-1">
                  Follower Seniority & Conversion Profile
                </h3>
              </div>
              <span className="text-[11px] font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-full border border-blue-500/20">
                Decision Makers
              </span>
            </div>

            <div className="space-y-4 mt-6">
              {[
                { title: 'Founders, C-Suite & Tech Executives', pct: 41, color: 'bg-blue-600' },
                { title: 'Engineering, AI & Product Architects', pct: 29, color: 'bg-indigo-500' },
                { title: 'Growth, Marketing & Sales Leaders', pct: 19, color: 'bg-sky-500' },
                { title: 'Venture Capitalists & Angel Investors', pct: 11, color: 'bg-purple-500' },
              ].map((demo, idx) => (
                <div key={idx} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[var(--text-primary)]">{demo.title}</span>
                    <span className="text-[var(--text-secondary)] font-mono">{demo.pct}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-[var(--bg-input)] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${demo.color} transition-all duration-700`}
                      style={{ width: `${demo.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-[var(--text-secondary)] mt-6 pt-4 border-t border-[var(--border-color)]">
              Audience quality index: <strong>70% decision makers (Founders + Tech Architects)</strong>, correlating with high organic conversion.
            </p>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 5. TOP PERFORMING POSTS                                                   */}
        {/* ========================================================================= */}
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-5 border-b border-[var(--border-color)]">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-500 flex items-center gap-1.5">
                <Flame className="w-4 h-4" /> Leaderboard
              </span>
              <h3 className="text-lg font-bold text-[var(--text-primary)] mt-1">
                Top Published Posts
              </h3>
            </div>
            <Link
              href="/posts"
              className="text-xs font-semibold text-blue-500 hover:underline flex items-center gap-1"
            >
              View All Posts <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Mobile Stacked Cards (<md) */}
          <div className="md:hidden space-y-3 mt-4">
            {(reportData?.topPosts || []).length > 0 ? (
              reportData?.topPosts.map((post) => (
                <div
                  key={post.id}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]/40 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2">
                      {post.title}
                    </p>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                      {post.badge}
                    </span>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5">
                    {post.platforms.map((p) => (
                      <span
                        key={p}
                        className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                        style={{ backgroundColor: PLATFORM_COLORS[p] || '#2563EB' }}
                      >
                        {p}
                      </span>
                    ))}
                    <span className="text-[11px] text-[var(--text-secondary)] font-mono ml-auto">
                      {post.formattedDate}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
                    <div className="flex items-center gap-4 text-xs">
                      <div>
                        <span className="text-[var(--text-secondary)]">Reach: </span>
                        <span className="font-mono font-bold text-[var(--text-primary)]">{post.reach}</span>
                      </div>
                      <div>
                        <span className="text-[var(--text-secondary)]">Score: </span>
                        <span className="font-mono font-bold text-emerald-500">{post.viralityScore}/100</span>
                      </div>
                    </div>
                    <button
                      onClick={() => router.push(`/composer?repurpose=${post.id}`)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-blue-600/10 hover:bg-blue-600 text-blue-500 hover:text-white font-semibold text-xs transition-colors"
                    >
                      Repurpose
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
                No published posts yet.
              </div>
            )}
          </div>

          {/* Desktop Table (>=md) */}
          <div className="hidden md:block overflow-x-auto mt-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)] uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-3">Post Snippet</th>
                  <th className="py-3 px-3">Channels</th>
                  <th className="py-3 px-3">Published</th>
                  <th className="py-3 px-3 text-right">Reach</th>
                  <th className="py-3 px-3 text-right">Virality Score</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)] font-medium">
                {(reportData?.topPosts || []).length > 0 ? (
                  reportData?.topPosts.map((post) => (
                    <tr key={post.id} className="hover:bg-[var(--bg-input)]/40 transition-colors">
                      <td className="py-3.5 px-3 max-w-sm truncate font-semibold text-[var(--text-primary)]">
                        {post.title}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1">
                          {post.platforms.map((p) => (
                            <span
                              key={p}
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                              style={{ backgroundColor: PLATFORM_COLORS[p] || '#2563EB' }}
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-[var(--text-secondary)] font-mono">
                        {post.formattedDate}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-[var(--text-primary)]">
                        {post.reach}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-emerald-500">
                        {post.viralityScore}/100
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                          {post.badge}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <button
                          onClick={() => {
                            router.push(`/composer?repurpose=${post.id}`);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600/10 hover:bg-blue-600 text-blue-500 hover:text-white font-semibold text-[11px] transition-colors"
                        >
                          Repurpose
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--text-secondary)]">
                      No published posts yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 6. EXPANDABLE QUICK VIRALITY DIAGNOSTIC BENCHMARK DRAWER                  */}
        {/* ========================================================================= */}
        <div className="bg-gradient-to-br from-[var(--bg-card)] to-[var(--bg-input)]/30 border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between cursor-pointer" onClick={() => setDiagnoseOpen(!diagnoseOpen)}>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-blue-600/10 border border-blue-500/20 text-blue-400">
                <Wand2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-[var(--text-primary)] flex items-center gap-2">
                  Draft Virality & Algorithm Pre-Flight Diagnostic
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400">
                    AI Scorer
                  </span>
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Test draft post opening hooks against algorithm benchmarks before publishing
                </p>
              </div>
            </div>
            <button className="text-xs font-bold text-blue-400 hover:underline px-3 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)]">
              {diagnoseOpen ? 'Collapse Scorer' : 'Test a Draft'}
            </button>
          </div>

          {diagnoseOpen && (
            <div className="mt-5 pt-5 border-t border-[var(--border-color)] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3">
                  <textarea
                    rows={3}
                    value={diagnoseText}
                    onChange={(e) => setDiagnoseText(e.target.value)}
                    placeholder="Paste draft post text here to evaluate opening hook, sentence cadence, and predicted virality score..."
                    className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-2xl p-3.5 text-base md:text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="sm:col-span-1 flex flex-col justify-between gap-2">
                  <select
                    value={diagnosePlatform}
                    onChange={(e) => setDiagnosePlatform(e.target.value)}
                    aria-label="Select platform for virality diagnosis"
                    className="min-h-[44px] w-full bg-[var(--bg-input)] border border-[var(--border-color)] text-base md:text-xs font-semibold rounded-xl p-2.5 text-[var(--text-primary)]"
                  >
                    <option value="LINKEDIN">LinkedIn</option>
                    <option value="X">X (Twitter)</option>
                    <option value="INSTAGRAM">Instagram</option>
                    <option value="FACEBOOK">Facebook</option>
                  </select>
                  <button
                    onClick={handleDiagnose}
                    disabled={isDiagnosing}
                    className="min-h-[44px] w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs"
                  >
                    {isDiagnosing ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Scoring...
                      </>
                    ) : (
                      <>
                        <Zap className="w-3.5 h-3.5" /> Analyze Hook
                      </>
                    )}
                  </button>
                </div>
              </div>

              {diagnosisResult && (
                <div className="p-4 rounded-2xl bg-[var(--bg-input)]/60 border border-[var(--border-color)] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[var(--text-primary)]">
                      Virality Rating: <span className="text-blue-400 font-mono text-sm">{diagnosisResult.viralityScore}/100</span>
                    </span>
                    <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                      Hook: {diagnosisResult.breakdown?.hookScore}/100
                    </span>
                  </div>
                  {diagnosisResult.improvedViralHook && (
                    <div className="p-3 rounded-xl bg-blue-600/10 border border-blue-500/20 text-xs">
                      <span className="font-extrabold text-blue-400 block mb-1">Recommended Viral Hook:</span>
                      <p className="text-[var(--text-primary)] font-medium italic">&ldquo;{diagnosisResult.improvedViralHook}&rdquo;</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
