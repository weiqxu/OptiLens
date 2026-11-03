package dev.optilens;

import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import org.junit.jupiter.api.Test;

class RuleVerificationGuidanceTest {
  private com.fasterxml.jackson.databind.JsonNode guidance(String db, String id) {
    var card =
        db.equals("calcite")
            ? Rules.cards().stream().filter(r -> r.id().equals(id)).findFirst().orElseThrow()
            : db.equals("starrocks")
                ? StarRocks.rules().stream()
                    .filter(r -> r.id().equals(id))
                    .findFirst()
                    .orElseThrow()
                : Trafodion.rule(id);
    return Json.MAPPER.valueToTree(RuleVerificationGuidance.describe(db, card, true));
  }

  @Test
  void documentedPrerequisitesReferenceRealCatalogEntries() {
    var ids = new HashSet<String>();
    Rules.cards().forEach(r -> ids.add(r.id()));
    StarRocks.rules().forEach(r -> ids.add(r.id()));
    Trafodion.rules().forEach(r -> ids.add(r.id()));
    var data = ExampleCases.resource("/rule-browser/verification-guidance.json");
    assertEquals(1, data.path("formatVersion").asInt());
    data.path("rules")
        .fields()
        .forEachRemaining(
            entry -> {
              assertTrue(ids.contains(entry.getKey()), entry.getKey());
              assertFalse(entry.getValue().path("reasons").isEmpty());
              assertFalse(entry.getValue().path("nextActions").isEmpty());
            });
  }

  @Test
  void everyUnverifiedEntryHasReasonsAndActionsWithoutGrantingProof() {
    for (var db : List.of("calcite", "starrocks", "trafodion")) {
      var cards =
          db.equals("calcite")
              ? Rules.cards()
              : db.equals("starrocks") ? StarRocks.rules() : Trafodion.rules();
      for (var card : cards) {
        var g = guidance(db, card.id());
        var coverage = ExampleVerification.coverage(db, card.id());
        assertEquals(
            coverage == null ? "unverified" : coverage.status(), g.path("status").asText());
        if (!g.path("status").asText().equals("verified")) {
          assertFalse(g.path("reasons").isEmpty(), card.id());
          assertFalse(g.path("nextActions").isEmpty(), card.id());
        } else {
          assertTrue(g.path("reasons").isEmpty());
          assertTrue(g.path("nextActions").isEmpty());
          assertFalse(g.has("diagnostics"), "Historical failures must not mask a newer proof");
        }
      }
    }
  }

  @Test
  void prerequisitesAndHistoricalFailuresAreSpecificButNotClaimedRejectionBranches() {
    var ctor = guidance("starrocks", "StarRocks.ReplaceScalarOperatorRule");
    assertTrue(ctor.path("nextActions").toString().contains("scalar-to-column"));
    assertEquals("requires-configuration", ctor.path("diagnostics").path("status").asText());
    var limit = guidance("starrocks", "StarRocks.LimitImplementationRule");
    assertTrue(limit.path("reasons").toString().contains("GLOBAL"));
    assertTrue(limit.path("note").asText().contains("not confirmed rejection branches"));
    var nativeRule = guidance("trafodion", "Trafodion.IndexJoinRule1");
    assertTrue(nativeRule.path("nextActions").toString().contains("index descriptors"));
    assertTrue(nativeRule.path("nextActions").toString().contains("stack trace"));
    assertTrue(
        nativeRule.path("reasons").toString().contains("exact failure stage/cause is unresolved"));
    assertTrue(nativeRule.path("diagnostics").path("authority").asText().contains("not rerun"));
    assertTrue(nativeRule.path("diagnostics").path("errorSamples").size() <= 3);
    var sort = guidance("calcite", "CoreRules.SORT_REMOVE");
    assertTrue(sort.path("nextActions").toString().contains("ordering traits"));
  }

  @Test
  void enumReferencesRequireMappingInsteadOfPretendingToBeExecutableRules() {
    var rule =
        StarRocks.rules().stream()
            .filter(r -> r.category().equals("Unmapped enum entries"))
            .findFirst()
            .orElseThrow();
    var g = guidance("starrocks", rule.id());
    assertNotEquals("verified", g.path("status").asText());
    assertTrue(g.path("reasons").toString().contains("without a mapped executable"));
    assertTrue(g.path("nextActions").toString().contains("Map the enum"));
  }
}
