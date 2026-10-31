package dev.optilens;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class TrafodionTests {
  @Test
  void valuesBridgePreservesTypesNullsEmptyRowsAndOriginalDocument() throws Exception {
    var request =
        Json.MAPPER.readValue(
            """
        {"database":"trafodion","inputMode":"plan","rules":[],"schema":[],
         "plan":{"planVersion":1,"rootId":"v","nodes":[
           {"id":"v","op":"Values","inputs":[],"attributes":{
             "columns":[{"name":"x","type":"DECIMAL","precision":9,"scale":2,"nullable":true}],
             "rows":[[null],[12.34]]}}]}}
        """,
            Model.Request.class);
    var encoded = Trafodion.nativeInput(request);
    var rows = encoded.path("plan").path("nodes").get(0).path("attributes").path("nativeRows");
    assertTrue(rows.get(0).get(0).path("valueIsNull").asBoolean());
    assertFalse(rows.get(1).get(0).path("valueIsNull").asBoolean());
    assertEquals(9, rows.get(1).get(0).path("precision").asInt());
    assertEquals(2, rows.get(1).get(0).path("scale").asInt());
    assertEquals("12.34", rows.get(1).get(0).path("value").asText());
    assertFalse(Json.MAPPER.valueToTree(request).toString().contains("nativeRows"));
    var empty = Json.MAPPER.valueToTree(request);
    ((com.fasterxml.jackson.databind.node.ArrayNode)
            empty.path("plan").path("nodes").get(0).path("attributes").path("rows"))
        .removeAll();
    var emptyInput = Json.MAPPER.treeToValue(empty, Model.Request.class);
    assertTrue(
        Trafodion.nativeInput(emptyInput)
            .path("plan")
            .path("nodes")
            .get(0)
            .path("attributes")
            .path("nativeRows")
            .isEmpty());
  }

  @Test
  void inventoryHasStableUniqueIdsAndNoInventedVerification() {
    assertEquals(66, Trafodion.rules().size());
    assertEquals(66, Trafodion.rules().stream().map(Model.RuleCard::id).distinct().count());
    assertTrue(
        Trafodion.rules().stream()
            .allMatch(
                r ->
                    r.runnable()
                        && r.source()
                            .matches(
                                "https://github.com/weiqxu/Trafodion-Lite/blob/"
                                    + Trafodion.COMMIT
                                    + "/core/sql/optimizer/.*#L[0-9]+")));
    assertTrue(
        Trafodion.examples().get("examples") instanceof java.util.List<?> list
            && list.size() == 19);
    Trafodion.sqlExamples().forEach(e -> Input.validate(e.input()));
    Trafodion.ruleExamples().forEach(e -> Input.validate(e.input()));
    assertEquals(66, Trafodion.coverage().size());
    assertTrue(
        Trafodion.coverage().stream().filter(c -> c.status().equals("verified")).count() <= 19);
  }

  @Test
  void routingNeverFallsBackToCalciteOrStarRocks() {
    assertEquals("trafodion", Engines.catalog("trafodion").get("database"));
    assertEquals("trafodion", Engines.planCapabilities("trafodion").get("database"));
    assertThrows(
        IllegalArgumentException.class,
        () -> Engines.validateRule("trafodion", "CoreRules.FILTER_MERGE"));
    assertDoesNotThrow(() -> Engines.validateRule("trafodion", "Trafodion.HashJoinRule"));
    assertEquals(java.util.List.of("sql", "plan"), Trafodion.capabilities().get("inputModes"));
  }

  @Test
  void missingOrWrongProvenanceNeverEnablesNativeRuntime(
      @org.junit.jupiter.api.io.TempDir java.nio.file.Path home) throws Exception {
    assertEquals(false, Trafodion.runtime(home).get("available"));
    java.nio.file.Files.writeString(
        home.resolve("provenance.json"), "{\"engine\":\"calcite\",\"protocolVersion\":1}");
    assertEquals(false, Trafodion.runtime(home).get("available"));
  }
}
