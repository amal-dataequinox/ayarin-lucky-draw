import { join } from "node:path";
import { existsSync } from "node:fs";
// Ship fonts with the renderer: minimal Docker and serverless hosts have no system fonts.
const directory = join(process.cwd(), "assets", "fonts");
if (!existsSync(join(directory, "DejaVuSans.ttf")))
  throw Error("Coupon fonts are missing from this deployment");
process.env.FONTCONFIG_FILE = join(directory, "fonts.conf");
