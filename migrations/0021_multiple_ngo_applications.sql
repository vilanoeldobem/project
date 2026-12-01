-- Accounts may represent more than one NGO. The existing CNPJ uniqueness stays in force.
DROP INDEX idx_ngos_one_active_per_applicant;
