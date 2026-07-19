-- CreateTable
CREATE TABLE "WhatsAppAuthState" (
    "id" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "WhatsAppAuthState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminSetting" (
    "id" SERIAL NOT NULL,
    "qrCode" TEXT,
    "whatsappConnected" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AdminSetting_pkey" PRIMARY KEY ("id")
);
