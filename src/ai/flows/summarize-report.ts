'use server';

/**
 * @fileOverview An AI agent for summarizing user-submitted reports.
 *
 * - summarizeReport - A function that takes report details and generates a summary.
 * - SummarizeReportInput - The input type for the summarizeReport function.
 * - SummarizeReportOutput - The return type for the summarizeReport function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const SummarizeReportInputSchema = z.object({
  reportedBy: z.string().describe("The email of the user who submitted the report."),
  entityType: z.string().describe("The type of entity being reported (e.g., 'Farm', 'Battery')."),
  entityName: z.string().describe("The name of the specific entity being reported."),
  reportDescription: z.string().describe("The user's description of the issue."),
});
export type SummarizeReportInput = z.infer<typeof SummarizeReportInputSchema>;


const SummarizeReportOutputSchema = z.object({
  summary: z.string().describe("A concise, one-sentence summary of the user's report suitable for a map notification. This summary will be publicly visible to other users on the map."),
});
export type SummarizeReportOutput = z.infer<typeof SummarizeReportOutputSchema>;


export async function summarizeReport(input: SummarizeReportInput): Promise<SummarizeReportOutput> {
  return summarizeReportFlow(input);
}

const prompt = ai.definePrompt({
  name: 'summarizeReportPrompt',
  input: { schema: SummarizeReportInputSchema },
  output: { schema: SummarizeReportOutputSchema },
  prompt: `You are an energy grid operations analyst. A user has submitted a field report. Your task is to create a very brief, one-sentence summary of the issue to be displayed as a notification on a map.

  Report Details:
  - Submitted by: {{{reportedBy}}}
  - Asset Type: {{{entityType}}}
  - Asset Name: {{{entityName}}}
  - Issue Description: "{{{reportDescription}}}"

  Generate a concise, one-sentence summary of the problem. For example: "User reports potential transformer issue at Beta Solar Fields." or "Visual anomaly reported for Main Substation Battery by user."
  
  Output should conform to the schema.`,
});

const summarizeReportFlow = ai.defineFlow(
  {
    name: 'summarizeReportFlow',
    inputSchema: SummarizeReportInputSchema,
    outputSchema: SummarizeReportOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
