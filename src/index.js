import app from './app.js';
import prisma from './prismaClient.js';

const PORT = process.env.PORT || 5000;

async function main() {
  await prisma.$connect();
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start', err);
  process.exit(1);
});