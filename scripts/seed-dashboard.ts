import { createOrEditMorningBrief } from "../src/lib/morning-brief";

async function main() {
  const { id, response } = await createOrEditMorningBrief();
  console.log(JSON.stringify({ id, response }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});