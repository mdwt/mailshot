#!/usr/bin/env node
import { syncSkills } from "./sync.js";

const { copied } = syncSkills();
const silent = process.argv.includes("--silent");

if (!silent) {
  console.log(`Synced ${copied.length} skill${copied.length === 1 ? "" : "s"}`);
}
