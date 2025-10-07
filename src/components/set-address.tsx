"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Home } from "lucide-react";

const addressSchema = z.object({
  address: z.string().min(10, { message: "Please enter a valid address." }),
});

type AddressValues = z.infer<typeof addressSchema>;

interface SetAddressProps {
  onAddressSet: (address: string) => void;
}

export function SetAddress({ onAddressSet }: SetAddressProps) {
  const form = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: { address: "" },
  });

  const onSubmit = (data: AddressValues) => {
    onAddressSet(data.address);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Home className="h-6 w-6" />
            Set Your Home Location
          </CardTitle>
          <CardDescription>
            Enter your address to see nearby energy sources on the map.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Your Address</FormLabel>
                    <FormControl>
                      <Input placeholder="123 Main St, San Francisco, CA" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full">
                Save Address & View Map
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
