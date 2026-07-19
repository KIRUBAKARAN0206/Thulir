const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const treatments = [
    {
      title: "Siddha Massage Therapy (Thokkanam)",
      desc: "A therapeutic physical manipulation technique used in Siddha medicine to treat Vatham imbalances, joint pains, and neurological conditions.\n\nIt involves 9 different techniques to stimulate energy flow and promote deep healing.",
      image: "https://images.unsplash.com/photo-1519823551278-64ac92734fb1?q=80&w=600&auto=format&fit=crop",
      category: "SIDDHA"
    },
    {
      title: "Herbal Poultice (Kizhi)",
      desc: "Warm herbal bundles applied rhythmically to the body. Highly effective for arthritis, muscle stiffness, and chronic joint pain.\n\nThe herbs are specially chosen based on your body constitution.",
      image: "https://images.unsplash.com/photo-1606335543042-57c525922933?q=80&w=600&auto=format&fit=crop",
      category: "SIDDHA"
    },
    {
      title: "Bone Setting (Varma Kalai)",
      desc: "Ancient Tamil martial art and healing technique that targets vital points (Varmam) to reset bones, relieve severe nerve compressions, and treat paralysis.",
      image: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?q=80&w=600&auto=format&fit=crop",
      category: "SIDDHA"
    },
    {
      title: "Electro-Acupuncture",
      desc: "A micro-current is passed through the acupuncture needles to provide continuous stimulation. \n\nExcellent for chronic pain management, muscle spasms, and neurological disorders like Sciatica.",
      image: "https://images.unsplash.com/photo-1602102146939-50ebcb156209?q=80&w=600&auto=format&fit=crop",
      category: "ACUPUNCTURE"
    },
    {
      title: "Cupping Therapy (Hijama)",
      desc: "Creating localized suction on the skin to mobilize blood flow in order to promote healing.\n\nHelps in deep tissue relaxation, releasing toxins, and reducing severe muscle tension.",
      image: "https://images.unsplash.com/photo-1515377905703-c4788e51af15?q=80&w=600&auto=format&fit=crop",
      category: "ACUPUNCTURE"
    },
    {
      title: "Acupressure Reflexology",
      desc: "Physical pressure applied to specific acupuncture points by the hand, elbow, or with various devices. \n\nA great alternative for patients who are highly sensitive to needles but still want the benefits of meridian therapy.",
      image: "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?q=80&w=600&auto=format&fit=crop",
      category: "ACUPUNCTURE"
    }
  ];

  console.log("Seeding mock treatments...");
  
  for (const t of treatments) {
    const created = await prisma.treatmentItem.create({
      data: t
    });
    console.log(`Created: ${created.title}`);
  }

  console.log("Mock treatments added successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
