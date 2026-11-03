package dev.optilens;

import static dev.optilens.Model.*;

import java.util.*;

/** Read-only catalog details, deliberately independent of worker/rule execution eligibility. */
public final class RuleBrowser {
  public static Map<String, Object> detail(String database, String id) {
    Engines.validateDatabase(database);
    var cards =
        database.equals("calcite")
            ? Rules.cards()
            : database.equals("starrocks") ? StarRocks.rules() : Trafodion.rules();
    var rule =
        cards.stream()
            .filter(r -> r.id().equals(id))
            .findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Unknown catalog rule: " + id));
    var catalog = Engines.catalog(database);
    var mapping = AssistantSources.instance().mapping(database, rule);
    var sources = new LinkedHashMap<String, Map<String, Object>>();
    for (String group : List.of("implementations", "configuration")) {
      var files = Json.MAPPER.convertValue(mapping.get(group), AssistantSources.File[].class);
      for (var file : files) {
        var value = new LinkedHashMap<String, Object>();
        value.put("file", file);
        value.put(
            "role",
            rule.category().equals("Unmapped enum entries") ? "registration-reference" : group);
        value.put("lineCount", AssistantSources.instance().lineCount(file.id()));
        value.put("startLine", AssistantSources.instance().focusLine(file.id(), rule));
        sources.putIfAbsent(file.id(), value);
      }
    }
    var result = new LinkedHashMap<String, Object>();
    result.put("database", database);
    result.put("engineVersion", catalog.get("engineVersion"));
    result.put("rule", rule);
    result.put("runtime", catalog.get("runtime"));
    result.put(
        "entryKind",
        rule.category().equals("Unmapped enum entries")
            ? "Unmapped enum entry"
            : "Catalogued implementation");
    result.put("sources", List.copyOf(sources.values()));
    result.put(
        "sourceNote",
        "Pinned source excerpts are available without an optimizer runtime. Indexed references are not a complete semantic dependency graph.");
    result.put("upstreamTests", upstreamTests(database, rule));
    result.put("illustration", illustration(id));
    result.put(
        "verification",
        RuleVerificationGuidance.describe(
            database,
            rule,
            Boolean.TRUE.equals(((Map<?, ?>) catalog.get("runtime")).get("available"))));
    return result;
  }

  private static Object illustration(String id) {
    for (var pattern : Illustrations.DATA.path("patterns"))
      for (var rule : pattern.path("rules")) if (rule.asText().equals(id)) return pattern;
    return null;
  }

  private static class Illustrations {
    static final com.fasterxml.jackson.databind.JsonNode DATA =
        ExampleCases.resource("/rule-browser/illustrations.json");
  }

  private static List<Map<String, String>> upstreamTests(String database, RuleCard rule) {
    if (!database.equals("starrocks")) return List.of();
    var result = new LinkedHashMap<String, Map<String, String>>();
    for (var entry : Inventory.DATA.path("classes")) {
      if (!rule.implementations().contains(entry.path("className").asText())) continue;
      for (var path : entry.path("tests"))
        result.put(
            path.asText(),
            Map.of(
                "path",
                path.asText(),
                "commit",
                StarRocks.COMMIT,
                "evidence",
                "Source test reference; execution not recorded here",
                "url",
                "https://github.com/StarRocks/starrocks/blob/"
                    + StarRocks.COMMIT
                    + "/"
                    + path.asText()));
    }
    return List.copyOf(result.values());
  }

  private static class Inventory {
    static final com.fasterxml.jackson.databind.JsonNode DATA =
        ExampleCases.resource("/starrocks-inventory.json");
  }

  private RuleBrowser() {}
}
