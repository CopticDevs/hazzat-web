# Shared Learning Engine 0.1.0

Pinned to CopticDevs/HazzatApp 265c551fdffb1249ce963a13258ff8939bf2de5d.
To refresh, run npm ci in its packages/learning-engine directory, then run
`node scripts/import-learning.mjs /path/to/HazzatApp/packages/learning-engine`
from the website root. The TypeScript modules use extensionless imports and one type cast for older DOM types. The website importer also exposes the existing renderer targets for the practice range preview. The generated
standalone Ajv validator includes only playback. Check kind before parsing.
No network access to the private package is required at build time.
