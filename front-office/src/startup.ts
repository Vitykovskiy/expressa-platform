import { showStartupFailure, startStartupSplash } from "./app/startup-splash";

startStartupSplash();

void import("./main").catch(showStartupFailure);
