-- CreateTable
CREATE TABLE "VisiteJour" (
    "userId" TEXT NOT NULL,
    "jour" DATE NOT NULL,

    CONSTRAINT "VisiteJour_pkey" PRIMARY KEY ("userId","jour")
);

-- CreateIndex
CREATE INDEX "VisiteJour_jour_idx" ON "VisiteJour"("jour");

-- AddForeignKey
ALTER TABLE "VisiteJour" ADD CONSTRAINT "VisiteJour_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

