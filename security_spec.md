# Especificação de Segurança Firestore — Serpente 3D Realista

## 1. Invariantes de Dados
1. Cada documento `/users/{userId}` pertence exclusivamente ao `uid == userId` autenticado com e-mail verificado do Google.
2. Nenhum usuário pode ler, listar ou alterar documentos privados (`/users/{userId}` ou `/users/{userId}/scores/{scoreId}`) de outro jogador.
3. Campos imutáveis (`uid`, `createdAt`) não podem ser modificados após a criação; timestamps devem corresponder a `request.time`.
4. Entradas do ranking global (`/leaderboard/{scoreId}`) nunca armazenam PII (`email`, telefone, endereço) e só podem ser criadas ou removidas pelo próprio autor (`uid == request.auth.uid`).
5. Todas as strings possuem limites explícitos de `.size()` e IDs seguem `^[a-zA-Z0-9_\-]+$`.

## 2. Payloads Maliciosos ("Dirty Dozen")
1. **Identity Spoofing em `/users/{otherUid}`**: usuário A tenta `setDoc` em `/users/userB` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: payload com campo extra `isAdmin: true` ou `role: 'admin'` -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
3. **Unverified Email Write**: token com `email_verified: false` tentando gravar -> `PERMISSION_DENIED`.
4. **Timestamp Forgery**: `createdAt` ou `updatedAt` diferente de `request.time` -> `PERMISSION_DENIED`.
5. **Immutable Field Mutation**: tentativa de alterar `uid` ou `createdAt` em `update` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: `scoreId` com 500 caracteres ou caracteres inválidos (`../`) -> `PERMISSION_DENIED` (`isValidId`).
7. **Resource Poisoning String**: `displayName` ou `playerName` acima de 80/60 caracteres -> `PERMISSION_DENIED`.
8. **Negative Score / Invalid Bounds**: `score: -100` ou `level: 0` -> `PERMISSION_DENIED`.
9. **Invalid Enum Injection**: `difficultyId: 'hack'` ou `environmentId: 'unknown'` -> `PERMISSION_DENIED`.
10. **PII Leak Attempt**: usuário B tentando `get` em `/users/userA` -> `PERMISSION_DENIED`.
11. **Leaderboard Impersonation**: usuário A criando `/leaderboard/x` com `uid: 'userB'` -> `PERMISSION_DENIED`.
12. **Blanket Collection Listing on `/users`**: tentativa de `list` em `/users` -> `PERMISSION_DENIED` (regra de `list` inexistente; apenas `get` para o dono).
