"use client";

import { useState } from "react";
import { useAuth, useUser } from "@/firebase";
import { sendEmailVerification } from "firebase/auth";
import { Button } from "./ui/button";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle } from "lucide-react";

export function VerifyEmailBanner() {
  const { user } = useUser();
  const auth = useAuth();
  const { toast } = useToast();
  const [isSending, setIsSending] = useState(false);

  const handleResendVerification = async () => {
    if (!user) return;
    setIsSending(true);
    try {
      await sendEmailVerification(user);
      toast({
        title: "Verification Email Sent",
        description: "Please check your inbox (and spam folder).",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error Sending Email",
        description: error.message || "An unexpected error occurred.",
      });
    } finally {
      setIsSending(false);
    }
  };

  if (!user || user.emailVerified) {
    return null;
  }

  return (
    <div className="absolute top-0 left-0 right-0 z-10 bg-yellow-100 border-b border-yellow-300 text-yellow-900 p-2 text-center text-sm">
      <div className="flex items-center justify-center gap-2">
        <AlertCircle className="h-4 w-4" />
        <span>
          Your email address is not verified. Please check your inbox or{" "}
          <Button
            variant="link"
            className="p-0 h-auto text-yellow-900 font-bold underline"
            onClick={handleResendVerification}
            disabled={isSending}
          >
            {isSending ? "Sending..." : "resend the verification email"}
          </Button>
          .
        </span>
      </div>
    </div>
  );
}
