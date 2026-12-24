-- Index du journal par type (T-128) : la liste des automatisations (échecs par workflow), le bilan des fins d'accès et
-- le webhook du Lab lisaient tout le journal pour n'en garder qu'un type. Additive, sans reprise de données.
CREATE INDEX "Activite_type_createdAt_idx" ON "Activite"("type", "createdAt");
