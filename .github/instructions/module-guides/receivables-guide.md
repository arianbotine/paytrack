# Receivables Guide

## Overview

Refactored module for receivables.

## Structure

Similar to payables: repositories, domain, use-cases, service, controller, dto.

## Key Use Cases

- Manage receivable transactions with installments.
- Recorrências (`modules/recurrences/`): `POST /receivables` aceita o bloco opcional `recurrence` (parcela única `1x`, sem recebimento imediato); `GET /receivables` executa `RecurrenceMaterializationService.ensureUpToDate` (Lazy Catch-up interno) e retorna metadados de série + `recurrenceSync`. Cancelamento irreversível (`POST /recurrences/:id/cancel`) e exclusão geral (`DELETE /recurrences/:id`) vivem no módulo `recurrences`.

## Patterns

- Symmetric to payables.</content>
<parameter name="filePath">/home/arian/workspace/paytrack/.github/module-guides/receivables-guide.md