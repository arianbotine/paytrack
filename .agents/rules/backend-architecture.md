---
trigger: glob
globs: "backend/src/**"
description: "Regras arquiteturais para módulos NestJS em backend/src (convivência entre módulos refatorados e legados)."
---

# Arquitetura de Módulos Backend

- Antes de implementar ou alterar um módulo em `backend/src/modules/`, inspecione o próprio módulo e módulos vizinhos para seguir o padrão adotado ali.
- Os módulos `payables`, `payments`, `receivables` e `reports` seguem a arquitetura refatorada (camadas separadas de repositories, domain, use-cases e services).
- Outros módulos podem ainda seguir o padrão legado; preserve a arquitetura existente do módulo e **não faça migrações arquiteturais incidentais** fora do escopo solicitado.
- Para detalhes estruturais e padrões específicos do módulo alterado, consulte o guia correspondente em `.github/instructions/backend-architecture.md` e `.github/instructions/module-guides/`, tratando o código e os testes atuais como fonte de verdade.
