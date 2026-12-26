-- CreateEnum
CREATE TYPE "message_role" AS ENUM ('user', 'assistant');

-- CreateEnum
CREATE TYPE "mission_outcome" AS ENUM ('completed', 'abandoned', 'failed');

-- CreateTable
CREATE TABLE "conversation" (
    "id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "turns" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "role" "message_role" NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "correction" (
    "id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "original" TEXT NOT NULL,
    "corrected" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "correction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mission_run" (
    "id" TEXT NOT NULL,
    "mission_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "start_turns" INTEGER NOT NULL,
    "progress" JSONB NOT NULL,
    "outcome" "mission_outcome",
    "evaluation" JSONB,
    "started_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "mission_run_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conversation_character_id_idx" ON "conversation"("character_id");

-- CreateIndex
CREATE UNIQUE INDEX "message_conversation_id_position_key" ON "message"("conversation_id", "position");

-- CreateIndex
CREATE INDEX "correction_message_id_idx" ON "correction"("message_id");

-- CreateIndex
CREATE INDEX "mission_run_conversation_id_idx" ON "mission_run"("conversation_id");

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correction" ADD CONSTRAINT "correction_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "message"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- RLS sem nenhuma policy: a API pública do Supabase (chave anon) não lê nem grava
-- nada. A API do app conecta como dona das tabelas e não é afetada.
ALTER TABLE "conversation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "message" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "correction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mission_run" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  -- não existe no banco temporário que o `prisma migrate dev` usa
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    ALTER TABLE "public"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;
