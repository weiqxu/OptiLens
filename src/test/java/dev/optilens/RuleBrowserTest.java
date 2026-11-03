package dev.optilens;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.*;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class RuleBrowserTest {
  @Test
  void allEntriesRemainReadableRegardlessOfExecutionEligibility() {
    for (var db : List.of("calcite", "starrocks", "trafodion")) {
      var rules =
          db.equals("calcite")
              ? Rules.cards()
              : db.equals("starrocks") ? StarRocks.rules() : Trafodion.rules();
      int indexed = 0;
      for (var rule : rules) {
        var detail = Json.MAPPER.valueToTree(RuleBrowser.detail(db, rule.id()));
        assertEquals(rule.id(), detail.path("rule").path("id").asText());
        if (!detail.path("sources").isEmpty()) indexed++;
        for (var source : detail.path("sources")) {
          String id = source.path("file").path("id").asText();
          var excerpt =
              AssistantSources.instance().get(id + ":" + source.path("startLine").asInt());
          assertEquals(db, excerpt.database());
          assertFalse(excerpt.text().isBlank());
          assertTrue(excerpt.endLine() <= source.path("lineCount").asInt());
        }
      }
      System.out.println("Offline source mapping: " + db + " " + indexed + "/" + rules.size());
      assertTrue(indexed > 0);
    }
  }

  @Test
  void unavailableEntriesAndNativeSourcesDoNotRequireAWorker() {
    var entry =
        StarRocks.rules().stream()
            .filter(r -> r.category().equals("Unmapped enum entries"))
            .findFirst()
            .orElseThrow();
    var detail = Json.MAPPER.valueToTree(RuleBrowser.detail("starrocks", entry.id()));
    assertEquals("Unmapped enum entry", detail.path("entryKind").asText());
    assertFalse(detail.path("verification").path("reasons").isEmpty());
    assertFalse(detail.path("verification").path("nextActions").isEmpty());
    assertFalse(detail.path("rule").path("runnable").asBoolean());
    var nativeDetail =
        Json.MAPPER.valueToTree(RuleBrowser.detail("trafodion", "Trafodion.JoinCommutativityRule"));
    assertFalse(nativeDetail.path("sources").isEmpty());
    assertEquals(
        Trafodion.COMMIT, nativeDetail.path("sources").get(0).path("file").path("commit").asText());
    assertEquals("illustrative", nativeDetail.path("illustration").path("evidence").asText());
  }

  @Test
  void javaSourceFocusFindsTheClassInsteadOfOnlyShowingTheLicense() {
    var detail =
        Json.MAPPER.valueToTree(RuleBrowser.detail("starrocks", "StarRocks.FoldConstantsRule"));
    assertTrue(detail.path("sources").get(0).path("startLine").asInt() > 1);
  }

  @Test
  void sourceIdsAreBoundedAndDoNotResolveArbitraryFiles() {
    assertThrows(IllegalArgumentException.class, () -> RuleBrowser.detail("trafodion", "unknown"));
    assertThrows(
        IllegalArgumentException.class, () -> AssistantSources.instance().get("/etc/passwd:1"));
    var detail =
        Json.MAPPER.valueToTree(RuleBrowser.detail("trafodion", "Trafodion.JoinCommutativityRule"));
    var source = detail.path("sources").get(0);
    String id = source.path("file").path("id").asText();
    assertThrows(IllegalArgumentException.class, () -> AssistantSources.instance().get(id + ":0"));
    assertThrows(
        IllegalArgumentException.class,
        () -> AssistantSources.instance().get(id + ":" + (source.path("lineCount").asInt() + 1)));
  }

  @Test
  void browsingEndpointsWorkWithoutAssistantConfiguration(@TempDir Path directory)
      throws Exception {
    try (var server = new Server(0, directory)) {
      var client = HttpClient.newHttpClient();
      String base = "http://127.0.0.1:" + server.port();
      var response =
          client.send(
              HttpRequest.newBuilder(
                      URI.create(
                          base + "/api/rules/Trafodion.JoinCommutativityRule?database=trafodion"))
                  .GET()
                  .build(),
              HttpResponse.BodyHandlers.ofString());
      assertEquals(200, response.statusCode());
      var source = Json.MAPPER.readTree(response.body()).path("sources").get(0);
      String id = source.path("file").path("id").asText();
      var excerpt =
          client.send(
              HttpRequest.newBuilder(URI.create(base + "/api/rule-sources/" + id + ":1"))
                  .GET()
                  .build(),
              HttpResponse.BodyHandlers.ofString());
      assertEquals(200, excerpt.statusCode());
      assertTrue(Json.MAPPER.readTree(excerpt.body()).path("text").asText().contains("Licensed"));
    }
  }
}
