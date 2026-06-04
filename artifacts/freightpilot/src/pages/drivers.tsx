import { useState } from "react";
import { Link } from "wouter";
import { useListDrivers } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, MapPin, Truck, Phone, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function Drivers() {
  const { data: drivers, isLoading } = useListDrivers();
  const [searchTerm, setSearchTerm] = useState("");

  const filteredDrivers = drivers?.filter(d => 
    d.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    d.equipmentType.toLowerCase().includes(searchTerm.toLowerCase()) ||
    d.homeBaseCity.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Drivers</h1>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Add Driver
        </Button>
      </div>

      <div className="flex items-center gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search drivers..." 
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i} className="animate-pulse">
              <CardHeader className="pb-2">
                <Skeleton className="h-5 w-32 mb-1" />
                <Skeleton className="h-4 w-24" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDrivers.map(driver => (
            <Link key={driver.id} href={`/drivers/${driver.id}`}>
              <Card className="hover-elevate cursor-pointer h-full transition-all">
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="text-lg">{driver.name}</CardTitle>
                      <div className="text-sm text-muted-foreground flex items-center mt-1">
                        <MapPin className="h-3 w-3 mr-1" />
                        {driver.homeBaseCity}, {driver.homeBaseState}
                      </div>
                    </div>
                    <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 capitalize">
                      {driver.equipmentType.replace('_', ' ')}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center text-slate-600">
                      <Phone className="h-4 w-4 mr-2 text-slate-400" />
                      {driver.phone}
                    </div>
                    <div className="flex items-center text-slate-600">
                      <Mail className="h-4 w-4 mr-2 text-slate-400" />
                      {driver.email}
                    </div>
                    {driver.currentLocation && (
                      <div className="flex items-center text-slate-600">
                        <Truck className="h-4 w-4 mr-2 text-slate-400" />
                        Current: <span className="font-medium ml-1 text-slate-900">{driver.currentLocation}</span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
          {filteredDrivers.length === 0 && (
            <div className="col-span-full py-12 text-center text-muted-foreground bg-slate-50 rounded-xl border border-dashed">
              No drivers found matching your search.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
