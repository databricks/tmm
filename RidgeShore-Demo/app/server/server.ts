import { createApp, analytics, jobs, server } from '@databricks/appkit';

// analytics(): the SQL files in config/queries, run on the bound SQL warehouse as the app's service principal.
// jobs(): "Run the foundation job" in the UI. DATABRICKS_JOB_ID is bound to the job resource in the bundle (CAN_MANAGE_RUN).
createApp({
  plugins: [analytics(), jobs(), server()],
}).catch(console.error);
