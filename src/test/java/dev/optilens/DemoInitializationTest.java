package dev.optilens;

import static dev.optilens.Model.*;
import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import org.junit.jupiter.api.Test;

class DemoInitializationTest {
  private Request request(String db, List<String> rules, Initialization initialization) {
    return new Request(
        "SELECT id FROM t",
        List.of(new Table("t", List.of(new Column("id", "INTEGER", false)))),
        rules,
        db,
        new Options(false, 10, initialization));
  }

  @Test
  void explicitEmptyMetadataEnablesTheTargetWithoutRunningRulesDuringSetup() throws Exception {
    var input =
        request(
            "calcite",
            List.of("PruneEmptyRules.EMPTY_TABLE_INSTANCE"),
            new Initialization(Map.of("t", 0.0), null));
    var changed = new Optimizer().optimize(input);
    assertFalse(changed.stages().get(0).events().isEmpty());
    assertTrue(changed.initial().raw().contains("TableScan"));
    assertTrue(changed.finalPlan().raw().contains("Values"));
    var baseline = new Optimizer().optimize(request("calcite", input.rules(), null));
    assertTrue(baseline.stages().get(0).events().isEmpty());
    var setupOnly =
        new Optimizer().optimize(request("calcite", List.of(), input.options().initialization()));
    assertEquals(setupOnly.initial(), setupOnly.finalPlan());
    assertTrue(setupOnly.stages().isEmpty());
    assertTrue(
        setupOnly.limitations().stream().anyMatch(s -> s.contains("Declared demo initialization")));
    var restored = Json.MAPPER.readValue(Json.MAPPER.writeValueAsBytes(changed), Run.class);
    Records.validate(restored);
    assertEquals(changed, restored);
  }

  @Test
  void initializationIsPerRequestAndRejectsUnsupportedOrInvalidMetadata() {
    assertNull(DemoInitialization.maxRowCount(request("calcite", List.of(), null), "t"));
    for (var bad :
        List.of(
            new Initialization(Map.of("unknown", 0.0), null),
            new Initialization(Map.of("t", -1.0), null),
            new Initialization(Map.of("t", 1.5), null),
            new Initialization(Map.of("t", Double.NaN), null),
            new Initialization(Map.of("t", Double.POSITIVE_INFINITY), null),
            new Initialization(Map.of("t", 1e13), null),
            new Initialization(Map.of("t", 0.0, "T", 1.0), null),
            new Initialization(null, Map.of("enable_rewrite_or_to_union_all_join", true))))
      assertThrows(
          IllegalArgumentException.class, () -> Input.validate(request("calcite", List.of(), bad)));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            Input.validate(
                request("starrocks", List.of(), new Initialization(Map.of("t", 0.0), null))));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            Input.validate(
                request(
                    "starrocks",
                    List.of(),
                    new Initialization(null, Map.of("arbitrary_setting", true)))));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            Input.validate(
                request(
                    "trafodion",
                    List.of(),
                    new Initialization(
                        null, Map.of("enable_rewrite_or_to_union_all_join", true)))));
    assertDoesNotThrow(
        () ->
            Input.validate(
                request(
                    "starrocks",
                    List.of(),
                    new Initialization(null, Map.of("cbo_derive_range_join_predicate", true)))));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            Input.validate(
                request(
                    "starrocks",
                    List.of(),
                    new Initialization(
                        null, Map.of("enable_cbo_derive_range_join_predicate", true)))));
    assertDoesNotThrow(
        () ->
            Input.validate(
                request(
                    "starrocks",
                    List.of(),
                    new Initialization(
                        null, Map.of("enable_rewrite_or_to_union_all_join", false)))));
  }
}
