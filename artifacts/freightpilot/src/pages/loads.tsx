import { useState } from "react";
import { Link } from "wouter";
import { useListLoads, LoadStatus } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, MapPin, Calendar, DollarSign } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export default function Loads() {
  const { data: loads, isLoading } = useListLoads();
  const [searchTerm, setSearchTerm] = useState("");

  const filteredLoads = loads?.filter(l => 
    l.originCity.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.destinationCity.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (l.brokerName && l.brokerName.toLowerCase().includes(searchTerm.toLowerCase()))
  ) || [];

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'delivered': return 'bg-green-100 text-green-800 border-green-200';
      case 'dispatched': return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'booked': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'negotiating': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'rejected': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Loads</h1>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Add Load
        </Button>
      </div>

      <div className="flex items-center gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search by city or broker..." 
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <Skeleton className="h-6 w-full max-w-md mb-4" />
                <Skeleton className="h-4 w-full max-w-sm" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredLoads.map(load => (
            <Link key={load.id} href={`/loads/${load.id}`}>
              <Card className="hover-elevate cursor-pointer transition-all">
                <CardContent className="p-4 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <Badge variant="outline" className={`capitalize ${getStatusColor(load.status)}`}>
                        {load.status}
                      </Badge>
                      {load.score && (
                        <Badge variant="secondary" className={
                          load.score >= 85 ? 'bg-green-100 text-green-800' :
                          load.score >= 70 ? 'bg-blue-100 text-blue-800' :
                          load.score >= 50 ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'
                        }>
                          Score: {load.score}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground capitalize">
                        {load.equipmentType.replace('_', ' ')}
                      </span>
                    </div>
                    
                    <div className="flex items-center gap-3 text-lg font-bold text-slate-900 mb-1">
                      <span>{load.originCity}, {load.originState}</span>
                      <span className="text-slate-400">→</span>
                      <span>{load.destinationCity}, {load.destinationState}</span>
                    </div>
                    
                    <div className="flex flex-wrap gap-4 text-sm text-slate-500 mt-2">
                      <div className="flex items-center">
                        <Calendar className="h-4 w-4 mr-1.5 text-slate-400" />
                        {format(new Date(load.pickupDate), 'MMM d')}
                        {load.deliveryDate && ` - ${format(new Date(load.deliveryDate), 'MMM d')}`}
                      </div>
                      <div className="flex items-center">
                        <DollarSign className="h-4 w-4 mr-1 text-slate-400" />
                        <span className="font-semibold text-slate-700">${load.rate.toLocaleString()}</span>
                        {load.loadedMiles && (
                           <span className="ml-1 text-xs">(${(load.rate / load.loadedMiles).toFixed(2)}/mi)</span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="md:text-right flex flex-row md:flex-col items-center md:items-end justify-between border-t md:border-t-0 md:border-l pt-4 md:pt-0 md:pl-6">
                    <div className="text-sm">
                      <p className="font-medium text-slate-900">{load.brokerName || 'Unknown Broker'}</p>
                      {load.driver && (
                        <p className="text-muted-foreground text-xs mt-0.5">Driver: {load.driver.name}</p>
                      )}
                    </div>
                    <Button variant="ghost" size="sm" className="mt-2 hidden md:inline-flex">View Details</Button>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
          {filteredLoads.length === 0 && (
            <div className="py-12 text-center text-muted-foreground bg-slate-50 rounded-xl border border-dashed">
              No loads found matching your search.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
