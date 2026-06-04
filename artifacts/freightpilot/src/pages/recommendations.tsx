import { useState } from "react";
import { useGetRecommendations } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, TrendingUp, AlertTriangle, Info, ChevronDown, ChevronUp, Truck, MapPin, Users, Building2, BarChart3 } from "lucide-react";

const TYPE_ICONS: Record<string, React.ReactNode> = {
  load: <Truck className="h-4 w-4" />,
  broker: <Building2 className="h-4 w-4" />,
  lane: <MapPin className="h-4 w-4" />,
  driver: <Users className="h-4 w-4" />,
  fleet: <BarChart3 className="h-4 w-4" />,
};

const TYPE_LABELS: Record<string, string> = {
  load: "Load",
  broker: "Broker",
  lane: "Lane",
  driver: "Driver",
  fleet: "Fleet",
};

const PRIORITY_CONFIG: Record<string, { badge: string; icon: React.ReactNode; label: string }> = {
  high: {
    badge: "bg-red-100 text-red-800 border-red-200",
    icon: <AlertTriangle className="h-4 w-4 text-red-500" />,
    label: "High Priority",
  },
  medium: {
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    icon: <TrendingUp className="h-4 w-4 text-amber-500" />,
    label: "Medium",
  },
  low: {
    badge: "bg-blue-100 text-blue-800 border-blue-200",
    icon: <Info className="h-4 w-4 text-blue-500" />,
    label: "Low",
  },
};

function ConfidenceBar({ score }: { score: number }) {
  const color = score >= 85 ? "bg-green-500" : score >= 70 ? "bg-blue-500" : "bg-amber-500";
  return (
    <div className="flex items-center gap-2 mt-2">
      <span className="text-xs text-muted-foreground w-20 shrink-0">Confidence</span>
      <div className="flex-1 h-1.5 rounded-full bg-slate-100">
        <div className={`h-1.5 rounded-full ${color} transition-all`} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-medium text-slate-600 w-8 text-right">{score}%</span>
    </div>
  );
}

function RecommendationCard({ rec }: { rec: any }) {
  const [expanded, setExpanded] = useState(false);
  const pConfig = PRIORITY_CONFIG[rec.priority] ?? PRIORITY_CONFIG.low;

  return (
    <Card className="border border-slate-200 shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className="mt-0.5 shrink-0">{pConfig.icon}</div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <Badge variant="outline" className={`text-xs capitalize ${pConfig.badge}`}>
                  {pConfig.label}
                </Badge>
                <Badge variant="secondary" className="text-xs flex items-center gap-1">
                  {TYPE_ICONS[rec.type]}
                  {TYPE_LABELS[rec.type] ?? rec.type}
                </Badge>
              </div>
              <p className="font-semibold text-slate-900 leading-snug">{rec.title}</p>
              <p className="text-sm text-slate-600 mt-1">{rec.description}</p>
            </div>
          </div>
        </div>

        <div className="mt-3 pl-7">
          <div className="flex items-center gap-2 text-sm font-medium text-green-700 bg-green-50 rounded-md px-3 py-1.5 border border-green-100 w-fit">
            <TrendingUp className="h-3.5 w-3.5" />
            {rec.estimatedImpact}
          </div>

          <ConfidenceBar score={rec.confidenceScore} />

          {expanded && (
            <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-100">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">AI Reasoning</p>
              <p className="text-sm text-slate-700 leading-relaxed">{rec.reasoning}</p>
            </div>
          )}

          <Button
            variant="ghost"
            size="sm"
            className="mt-2 text-xs text-muted-foreground px-0 hover:bg-transparent hover:text-slate-900"
            onClick={() => setExpanded(e => !e)}
          >
            {expanded ? (
              <><ChevronUp className="h-3.5 w-3.5 mr-1" /> Hide reasoning</>
            ) : (
              <><ChevronDown className="h-3.5 w-3.5 mr-1" /> See AI reasoning</>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

const FILTER_OPTIONS = ["All", "High", "Medium", "Low", "Load", "Lane", "Driver", "Fleet", "Broker"];

export default function Recommendations() {
  const { data: recs, isLoading, refetch } = useGetRecommendations();
  const [filter, setFilter] = useState("All");

  const filtered = (recs ?? []).filter(r => {
    if (filter === "All") return true;
    const fl = filter.toLowerCase();
    if (["high", "medium", "low"].includes(fl)) return r.priority === fl;
    return r.type === fl;
  });

  const highCount = (recs ?? []).filter(r => r.priority === "high").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-purple-500" />
            AI Recommendation Center
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            AI-powered insights to grow your dispatch business
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <Sparkles className="h-4 w-4 mr-2 text-purple-500" />
          Refresh
        </Button>
      </div>

      {highCount > 0 && !isLoading && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-red-500 shrink-0" />
            <p className="text-sm text-red-800 font-medium">
              {highCount} high-priority action{highCount > 1 ? "s" : ""} require{highCount === 1 ? "s" : ""} your attention today.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTER_OPTIONS.map(f => (
          <Button
            key={f}
            variant={filter === f ? "default" : "outline"}
            size="sm"
            className="text-xs h-7"
            onClick={() => setFilter(f)}
          >
            {f}
            {f === "All" && recs && (
              <span className="ml-1.5 text-xs opacity-70">({recs.length})</span>
            )}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4, 5].map(i => (
            <Card key={i}>
              <CardContent className="p-5">
                <Skeleton className="h-5 w-2/3 mb-3" />
                <Skeleton className="h-4 w-full max-w-md mb-2" />
                <Skeleton className="h-3 w-1/3" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-12 text-center">
            <Sparkles className="h-10 w-10 text-purple-300 mx-auto mb-3" />
            <p className="text-slate-500 font-medium">No recommendations for this filter</p>
            <p className="text-sm text-muted-foreground mt-1">
              {filter === "All"
                ? "Add more loads and drivers to generate AI insights."
                : `Try switching the filter to see other recommendations.`}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map(rec => (
            <RecommendationCard key={rec.id} rec={rec} />
          ))}
        </div>
      )}

      {!isLoading && recs && recs.length > 0 && (
        <Card className="bg-slate-50 border-slate-200">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 leading-relaxed">
              <strong className="text-slate-700">About these recommendations:</strong> AI insights are generated from your actual load, driver, compliance, and revenue data. Confidence scores reflect data quality and pattern strength. High-priority items should be acted on today.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
