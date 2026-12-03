#!/usr/bin/env node
import process from "node:process";
import { runMain } from "citty";
import { createFrameworkCli } from "./index.js";
await runMain(createFrameworkCli());
void process;
