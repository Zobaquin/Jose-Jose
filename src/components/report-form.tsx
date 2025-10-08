"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, addDocumentNonBlocking } from "@/firebase";
import { collection, serverTimestamp } from "firebase/firestore";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import type { Farm, Battery } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

const reportFormSchema = z.object({
  entityType: z.enum(["Farm", "Battery"], {
    required_error: "You need to select an entity type.",
  }),
  entityId: z.string({ required_error: "Please select an entity to report." }),
  description: z
    .string()
    .min(10, { message: "Description must be at least 10 characters." })
    .max(500, { message: "Description must not be longer than 500 characters." }),
});

type ReportFormValues = z.infer<typeof reportFormSchema>;

interface ReportFormProps {
  farms: Farm[];
  batteries: Battery[];
}

export function ReportForm({ farms, batteries }: ReportFormProps) {
  const router = useRouter();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const form = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema),
  });

  const entityType = form.watch("entityType");

  async function onSubmit(data: ReportFormValues) {
    if (!user || !firestore) {
      toast({
        variant: "destructive",
        title: "Authentication Error",
        description: "You must be logged in to submit a report.",
      });
      return;
    }
    
    try {
      const reportsCollection = collection(firestore, "reports");
      await addDocumentNonBlocking(reportsCollection, {
        ...data,
        reportedBy: user.email,
        userId: user.uid,
        timestamp: serverTimestamp(),
      });

      toast({
        title: "Report Submitted",
        description: "Thank you for your feedback. Navigating back to the map...",
      });

      router.push("/");
    } catch (error: any) {
      console.error("Failed to submit report:", error);
      toast({
        variant: "destructive",
        title: "Submission Failed",
        description: error.message || "An unexpected error occurred.",
      });
    }
  }

  return (
    <Card className="w-full max-w-2xl">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardHeader>
            <CardTitle>Submit a Report</CardTitle>
            <CardDescription>
              Report an issue with a farm or battery.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <FormField
              control={form.control}
              name="entityType"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel>What are you reporting?</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="flex flex-col space-y-1"
                    >
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="Farm" />
                        </FormControl>
                        <FormLabel className="font-normal">Farm</FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="Battery" />
                        </FormControl>
                        <FormLabel className="font-normal">Battery</FormLabel>
                      </FormItem>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {entityType && (
              <FormField
                control={form.control}
                name="entityId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Which {entityType}?</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={`Select a ${entityType}`} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(entityType === "Farm" ? farms : batteries).map(
                          (entity) => (
                            <SelectItem key={entity.id} value={entity.id}>
                              {entity.name}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Describe the issue in detail..."
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    Please provide as much detail as possible.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

             <FormItem>
              <FormLabel>Reported By</FormLabel>
              <FormControl>
                <Input
                  readOnly
                  value={user?.email || "Loading..."}
                  className="bg-muted"
                />
              </FormControl>
             </FormItem>
          </CardContent>
          <CardFooter className="flex justify-end gap-2">
             <Button variant="outline" onClick={() => router.push('/')}>
              Cancel
            </Button>
            <Button type="submit">Submit Report</Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
