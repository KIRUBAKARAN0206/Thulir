const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const products = await prisma.product.findMany();
  
  if (products.length === 0) {
    console.log("No products found in the database to update.");
    return;
  }

  const mockSpecs = {
    "Fragrance": "Natural Herbal",
    "Type": "Wellness Product",
    "Use": "Daily health & wellness",
    "Organic": "Yes",
    "Brand": "Thulir Healthcare",
    "Packaging Type": "Sealed Bottle",
    "Shelf Life": "24 Months"
  };

  let count = 0;
  for (const p of products) {
    await prisma.product.update({
      where: { id: p.id },
      data: { specifications: mockSpecs }
    });
    count++;
  }

  console.log(`Successfully added mock specifications to ${count} products!`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
