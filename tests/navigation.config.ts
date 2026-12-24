import {defineConfig} from '@playwright/test';
import stable from '../playwright.config';
export default defineConfig({...stable,testDir:'./navigation'});
