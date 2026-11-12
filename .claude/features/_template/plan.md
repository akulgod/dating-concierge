# <Feature name>: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: draft <!-- draft → approved (user only) → building → done -->

## Design summary
<!-- One paragraph: the shape of the solution. -->

## Data model
<!-- Tables/columns/constraints/indexes/enums. Short DDL-like sketches are fine when they pin a decision. -->

## Access control
| Resource | anonymous | user (own) | user (other) | admin | enforced by |
|----------|-----------|------------|--------------|-------|-------------|
|          |           |            |              |       | DB policy / server check |

<!-- Exact rule expressions. Privileged functions: signature, logic, who can call them. -->

## Server logic
<!-- Each endpoint / action / background job: name, file, input schema, auth requirement, effects, response/redirect, errors. -->

## Integrations
<!-- LLM / third-party services: what is sent (esp. user data), contract, failure handling. "None" if none. -->

## UI
<!-- Pages/components, states (empty/loading/error/success), copy references to spec. -->

## Privacy enforcement
<!-- How each privacy & safety principle in CLAUDE.md is enforced in code for this feature. -->

## Ops & config
<!-- New deps, env vars (.env.example), cron schedules, hosted dashboard steps, paid services. "None" if none. -->

## Decisions & risks
- **D1:** <decision>, because <why>.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T01 | <unit / integration / DB / e2e / manual> | <test file or manual steps> |

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 |      | sonnet | none      | A              | todo   |

## Questions for the user
1.
