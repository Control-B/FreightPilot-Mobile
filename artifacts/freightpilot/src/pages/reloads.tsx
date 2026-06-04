import { useListReloadSuggestions, useListDrivers } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, MapPin, DollarSign, Lightbulb, ArrowRight } from "lucide-react";

export default function Reloads() {
  const { data: suggestions, isLoading } = useListReloadSuggestions();
  const { data: drivers } = useListDrivers();

  const driverMap = new Map((drivers || []).map(d => [d.id, d]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reload Suggestions</h1>
        <p className="text-sm text-muted-foreground">AI-powered next-load recommendations to minimize deadhead and maximize revenue</p>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1,2,3].map(i => (
            <Card key={i}>
              <CardContent className="h-28 animate-pulse bg-slate-50" />
            </Card>
          ))}
        </div>
      ) : !suggestions || suggestions.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground border-2 border-dashed rounded-xl">
          <RefreshCw className="h-12 w-12 mx-auto mb-3 text-slate-300" />
          <p className="font-medium">No reload suggestions available</p>
          <p className="text-sm mt-1">Add active loads to get AI reload recommendations</p>
        </div>
      ) : (
        <div className="space-y-4">
          {suggestions.map((suggestion: any, idx: number) => {
            const driver = suggestion.driverId ? driverMap.get(suggestion.driverId) : null;
            const rpm = suggestion.estimatedRate && suggestion.suggestedOriginCity
              ? null // Miles not available in suggestion
              : null;
            return (
              <Card key={suggestion.id || idx} className="hover:shadow-md transition-shadow border-l-4 border-l-primary">
                <CardContent className="p-4 md:p-6">
                  <div className="flex flex-col md:flex-row md:items-start gap-4">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <Badge className="bg-primary/10 text-primary border-primary/20">
                          <RefreshCw className="h-3 w-3 mr-1" /> Reload #{idx + 1}
                        </Badge>
                        {driver && (
                          <Badge variant="outline" className="text-slate-600">
                            {driver.name}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-base font-bold text-slate-900 mb-3">
                        <MapPin className="h-4 w-4 text-primary flex-shrink-0" />
                        <span>{suggestion.suggestedOriginCity}, {suggestion.suggestedOriginState}</span>
                        <ArrowRight className="h-4 w-4 text-slate-400" />
                        <span>{suggestion.suggestedDestCity}, {suggestion.suggestedDestState}</span>
                      </div>

                      {suggestion.explanation && (
                        <div className="flex items-start gap-2 text-sm text-slate-600 bg-amber-50 border border-amber-100 rounded-lg p-3">
                          <Lightbulb className="h-4 w-4 text-amber-500 flex-shrink-0 mt-0.5" />
                          <p>{suggestion.explanation}</p>
                        </div>
                      )}
                    </div>

                    {suggestion.estimatedRate && (
                      <div className="flex-shrink-0 bg-green-50 border border-green-100 rounded-xl p-4 text-center min-w-[140px]">
                        <DollarSign className="h-5 w-5 text-green-600 mx-auto mb-1" />
                        <div className="text-2xl font-bold text-green-700">
                          ${suggestion.estimatedRate.toLocaleString()}
                        </div>
                        <div className="text-xs text-green-600 mt-0.5">Est. Rate</div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="bg-slate-50 border-dashed">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Lightbulb className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
            <div className="text-sm text-slate-600">
              <p className="font-semibold text-slate-800 mb-1">Reload Strategy Tips</p>
              <ul className="space-y-1 list-disc list-inside">
                <li>Target reloads within 150 miles of delivery to minimize deadhead</li>
                <li>Book reloads 24-48 hours in advance for best rate availability</li>
                <li>Southeast corridor (ATL→CLT→NSH) is strong this week for dry van</li>
                <li>Aim for $2.80+/mi to hit weekly revenue targets</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
