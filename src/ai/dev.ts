'use server';
import { config } from 'dotenv';
config();

import '@/ai/flows/optimize-energy-rerouting.ts';
import '@/ai/flows/summarize-report.ts';
