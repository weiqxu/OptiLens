package dev.optilens;

import static org.junit.jupiter.api.Assertions.*;

import java.util.HashSet;
import java.util.List;
import org.junit.jupiter.api.Test;

class RuleVerificationAuditTest {
  @Test
  void triageAccountsForEveryRuleAndDoesNotPromoteReferences() {
    for (var db : List.of("calcite", "starrocks", "trafodion")) {
      var report = Json.MAPPER.valueToTree(RuleVerificationAudit.database(db));
      int expected =
          db.equals("calcite")
              ? Rules.cards().size() - 5
              : db.equals("starrocks") ? StarRocks.rules().size() : Trafodion.rules().size();
      assertEquals(expected, report.path("entries").size());
      var ids = new HashSet<String>();
      int references = 0, probes = 0;
      for (var entry : report.path("entries")) {
        assertTrue(ids.add(entry.path("id").asText()));
        assertFalse(entry.path("reason").asText().isBlank());
        if (entry.has("probeEvidence")) {
          probes++;
          assertTrue(
              entry.path("probeEvidence").path("authority").asText().contains("never grants"));
        }
        if (entry.path("workState").asText().equals("reference-only")) {
          references++;
          assertNotEquals("verified", entry.path("verification").asText());
        }
        if (!entry.path("workState").asText().equals("verified"))
          assertFalse(entry.path("nextActions").isEmpty());
      }
      if (db.equals("starrocks")) {
        assertEquals(20, references);
        assertEquals(262, probes);
      }
      if (db.equals("trafodion")) assertEquals(66, probes);
    }
  }
}
