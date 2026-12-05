-- AlterTable
ALTER TABLE "User"
ADD COLUMN "recoveryPinHash" TEXT,
ADD COLUMN "passwordResetCodeHash" TEXT,
ADD COLUMN "passwordResetExpiresAt" TIMESTAMP(3),
ADD COLUMN "passwordResetAttempts" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Streak" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "freezeShields" INTEGER NOT NULL DEFAULT 1,
    "lastIgnitedDate" TEXT,
    "lastFrozenDate" TEXT,
    "flameStage" TEXT NOT NULL DEFAULT 'spark',
    "unlockedBadges" JSONB NOT NULL DEFAULT '[]',
    "activeThemeBadge" TEXT,
    "lastNudgeAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Streak_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyCheckIn" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "ritualType" TEXT NOT NULL,
    "answerText" TEXT,
    "moodEmoji" TEXT,
    "photoUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StreakMilestone" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "milestoneDays" INTEGER NOT NULL,
    "badgeKey" TEXT NOT NULL,
    "badgeTitle" TEXT NOT NULL,
    "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StreakMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Streak_roomId_key" ON "Streak"("roomId");

-- CreateIndex
CREATE INDEX "DailyCheckIn_roomId_dateKey_idx" ON "DailyCheckIn"("roomId", "dateKey");

-- CreateIndex
CREATE UNIQUE INDEX "DailyCheckIn_roomId_userId_dateKey_key" ON "DailyCheckIn"("roomId", "userId", "dateKey");

-- CreateIndex
CREATE UNIQUE INDEX "StreakMilestone_roomId_milestoneDays_key" ON "StreakMilestone"("roomId", "milestoneDays");

-- AddForeignKey
ALTER TABLE "Streak" ADD CONSTRAINT "Streak_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyCheckIn" ADD CONSTRAINT "DailyCheckIn_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyCheckIn" ADD CONSTRAINT "DailyCheckIn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StreakMilestone" ADD CONSTRAINT "StreakMilestone_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;
