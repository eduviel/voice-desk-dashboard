import { config } from "@matter/nodejs/config";

// Must run before anything else from matter.js: this process has its own
// settings, shutdown, and error handling, and the library would add a second set.
config.loadConfigFile = false;
config.loadProcessArgv = false;
config.loadProcessEnv = false;
config.trapProcessSignals = false;
config.trapUnhandledErrors = false;
config.setProcessExitCodeOnError = false;
