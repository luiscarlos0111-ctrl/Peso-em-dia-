# Peso em Dia — Android

Aplicativo instalável Android de diário de peso, em português. Funciona offline, sem depender do site nem exigir internet. Os arquivos da interface são incorporados ao APK e os dados ficam no armazenamento privado local do aplicativo (SharedPreferences, com gravação síncrona).

## Recursos
- Um registro de peso por data; inserir, editar e excluir com confirmação.
- Anotações, gráfico de evolução, variação em relação à medição inicial e à anterior.
- Períodos de 7, 30 e 90 dias e histórico completo.
- Filtro por data, peso ou nota.
- Exportação CSV e backup JSON com restauração por data.
- Nenhuma comunicação com servidores. Faça backups antes de desinstalar ou limpar dados do aplicativo.

## Compilar
Requer JDK 17, Gradle 8.10.2 e Android SDK 35. Abra o projeto no Android Studio ou execute:

```sh
gradle :app:assembleDebug :app:lintDebug
```

O APK de teste assinado com a chave de depuração é gerado em `app/build/outputs/apk/debug/app-debug.apk`. O workflow GitHub Actions compila e publica o instalador como artefato. Não é uma distribuição Google Play.

## Testes
```sh
node --check app/src/main/assets/app.mjs
node --test tests/model.test.mjs
```

Os testes cobrem validação, cadastro/edição/exclusão por data, cálculos, filtros, backup, CSV e gráfico. A compilação Android e o teste em aparelho devem ser verificados separadamente.
