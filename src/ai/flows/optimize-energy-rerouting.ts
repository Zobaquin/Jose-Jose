'use server';

/**
 * @fileOverview An AI agent for optimizing energy rerouting from farms to priority locations when normal supply is disrupted.
 *
 * - optimizeEnergyRerouting - A function that handles the energy rerouting process.
 * - OptimizeEnergyReroutingInput - The input type for the optimizeEnergyRerouting function.
 * - OptimizeEnergyReroutingOutput - The return type for the optimizeEnergyRerouting function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const OptimizeEnergyReroutingInputSchema = z.object({
  disruptedLocation: z.string().describe('The location where the normal energy supply is disrupted.'),
  priorityLocations: z.array(z.string()).describe('A list of priority locations that need energy supply.'),
  availableFarms: z.array(z.object({
    location: z.string(),
    capacity: z.number().describe('The energy capacity of the farm.'),
  })).describe('A list of available farms with their locations and energy capacities.'),
  currentBatteryLevels: z.array(z.object({
    location: z.string(),
    level: z.number().describe('The current energy level of the battery.'),
  })).describe('A list of batteries with their locations and current energy levels.'),
});
export type OptimizeEnergyReroutingInput = z.infer<typeof OptimizeEnergyReroutingInputSchema>;

const OptimizeEnergyReroutingOutputSchema = z.object({
  reroutingPlan: z.array(z.object({
    farmLocation: z.string().describe('The location of the farm providing energy.'),
    priorityLocation: z.string().describe('The priority location receiving energy.'),
    energyAmount: z.number().describe('The amount of energy to be rerouted.'),
  })).describe('A detailed plan for rerouting energy from farms to priority locations.'),
  estimatedBatteryDrain: z.array(z.object({
    location: z.string().describe('The location of the battery.'),
    drain: z.number().describe('The estimated energy drain from the battery.'),
  })).describe('Estimated energy drain from each battery in the rerouting plan.'),
  overallAssessment: z.string().describe('An overall assessment of the rerouting plan, including potential risks and benefits.'),
});
export type OptimizeEnergyReroutingOutput = z.infer<typeof OptimizeEnergyReroutingOutputSchema>;

export async function optimizeEnergyRerouting(input: OptimizeEnergyReroutingInput): Promise<OptimizeEnergyReroutingOutput> {
  return optimizeEnergyReroutingFlow(input);
}

const prompt = ai.definePrompt({
  name: 'optimizeEnergyReroutingPrompt',
  input: {schema: OptimizeEnergyReroutingInputSchema},
  output: {schema: OptimizeEnergyReroutingOutputSchema},
  prompt: `You are an expert in energy grid optimization.

  Given the following information about a disruption in energy supply, available farms, and priority locations, determine the optimal energy rerouting plan.

  Disrupted Location: {{{disruptedLocation}}}
  Priority Locations: {{#each priorityLocations}}{{{this}}}, {{/each}}
  Available Farms: {{#each availableFarms}}Location: {{{location}}}, Capacity: {{{capacity}}}, {{/each}}
  Current Battery Levels: {{#each currentBatteryLevels}}Location: {{{location}}}, Level: {{{level}}}, {{/each}}

  Provide a detailed rerouting plan, including which farm should supply energy to which priority location, and the amount of energy to be rerouted.
  Also, estimate the energy drain from each battery involved in the rerouting plan.
  Finally, provide an overall assessment of the rerouting plan, including potential risks and benefits.

  Output should conform to the schema: ${JSON.stringify(OptimizeEnergyReroutingOutputSchema.describe)}`,
});

const optimizeEnergyReroutingFlow = ai.defineFlow(
  {
    name: 'optimizeEnergyReroutingFlow',
    inputSchema: OptimizeEnergyReroutingInputSchema,
    outputSchema: OptimizeEnergyReroutingOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
