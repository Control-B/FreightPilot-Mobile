import { useState } from "react";
import { useParams } from "wouter";
import { CheckCircle2, XCircle, Loader2, AlertCircle, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type ConfirmState = "idle" | "loading" | "confirmed" | "issue" | "already_responded" | "error";

export default function ConfirmPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [state, setState] = useState<ConfirmState>("idle");
  const [priorResponse, setPriorResponse] = useState<string | null>(null);

  async function submit(response: "confirmed" | "issue") {
    setState("loading");
    try {
      const res = await fetch(`/api/notify/confirm/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response }),
      });
      const data = await res.json();
      if (!res.ok) {
        setState("error");
        return;
      }
      if (data.message === "Already responded") {
        setPriorResponse(data.response);
        setState("already_responded");
        return;
      }
      setState(response === "confirmed" ? "confirmed" : "issue");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-primary/10 mb-4">
            <Truck className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">FreightPilot</h1>
          <p className="text-muted-foreground text-sm mt-1">Driver Confirmation</p>
        </div>

        <Card className="shadow-lg border-slate-200">
          <CardContent className="p-8">
            {state === "idle" && (
              <div className="space-y-6">
                <div className="text-center">
                  <p className="text-lg font-semibold text-slate-900 mb-2">
                    You've been booked on a load
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Please confirm your availability or let dispatch know if there's an issue.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3">
                  <Button
                    className="h-14 text-base bg-green-600 hover:bg-green-700 text-white gap-3"
                    onClick={() => submit("confirmed")}
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    I'm Confirmed — Ready to Roll
                  </Button>
                  <Button
                    variant="outline"
                    className="h-14 text-base border-red-300 text-red-700 hover:bg-red-50 gap-3"
                    onClick={() => submit("issue")}
                  >
                    <AlertCircle className="h-5 w-5" />
                    Issue — Please Call Me
                  </Button>
                </div>
                <p className="text-xs text-center text-muted-foreground">
                  Your dispatcher will be notified immediately.
                </p>
              </div>
            )}

            {state === "loading" && (
              <div className="py-8 flex flex-col items-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Recording your response…</p>
              </div>
            )}

            {state === "confirmed" && (
              <div className="py-6 text-center space-y-4">
                <div className="h-16 w-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-9 w-9 text-green-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">You're Confirmed!</h2>
                  <p className="text-sm text-muted-foreground mt-2">
                    Your dispatcher has been notified. Have a safe trip!
                  </p>
                </div>
              </div>
            )}

            {state === "issue" && (
              <div className="py-6 text-center space-y-4">
                <div className="h-16 w-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto">
                  <AlertCircle className="h-9 w-9 text-amber-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Issue Flagged</h2>
                  <p className="text-sm text-muted-foreground mt-2">
                    Your dispatcher has been notified and will call you shortly.
                  </p>
                </div>
              </div>
            )}

            {state === "already_responded" && (
              <div className="py-6 text-center space-y-4">
                <div className="h-16 w-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-9 w-9 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Already Responded</h2>
                  <p className="text-sm text-muted-foreground mt-2">
                    You previously responded:{" "}
                    <span className="font-medium capitalize text-slate-800">
                      {priorResponse === "confirmed" ? "Confirmed" : "Issue flagged"}
                    </span>
                  </p>
                </div>
              </div>
            )}

            {state === "error" && (
              <div className="py-6 text-center space-y-4">
                <div className="h-16 w-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                  <XCircle className="h-9 w-9 text-red-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Link Not Found</h2>
                  <p className="text-sm text-muted-foreground mt-2">
                    This confirmation link is invalid or has expired. Please contact your dispatcher directly.
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-400 mt-6">
          Powered by FreightPilot.ai
        </p>
      </div>
    </div>
  );
}
