package dev.optilens;

import static dev.optilens.Model.*;

import java.util.*;

/** Explicit, bounded prerequisites applied before input construction, never rule evidence. */
public final class DemoInitialization {
  private static final Set<String> STARROCKS_VARIABLES =
      Set.of("enable_rewrite_or_to_union_all_join", "enable_cbo_derive_range_join_predicate");

  public static Initialization get(Request request) {
    return request.options() == null ? null : request.options().initialization();
  }

  public static void validate(Request request) {
    var init = get(request);
    if (init == null) return;
    var rows = init.tableMaxRowCounts();
    if (rows != null && !rows.isEmpty()) {
      Input.require(
          request.database().equals("calcite"),
          "tableMaxRowCounts initialization is supported only by Calcite");
      Input.require(rows.size() <= request.schema().size(), "Too many initialized tables");
      var seen = new HashSet<String>();
      rows.forEach(
          (name, count) -> {
            Input.require(
                name != null && seen.add(name.toLowerCase(Locale.ROOT)),
                "Duplicate or missing initialized table name");
            Input.require(
                request.schema().stream().anyMatch(t -> t.name().equalsIgnoreCase(name)),
                "Unknown initialized table: " + name);
            Input.require(
                count != null
                    && Double.isFinite(count)
                    && count >= 0
                    && count <= 1e12
                    && count == Math.rint(count),
                "Table maximum row counts must be whole finite values between 0 and 1000000000000");
          });
    }
    var variables = init.sessionVariables();
    if (variables != null && !variables.isEmpty()) {
      Input.require(
          request.database().equals("starrocks"),
          "sessionVariables initialization is supported only by StarRocks");
      Input.require(variables.size() <= STARROCKS_VARIABLES.size(), "Too many session variables");
      variables.forEach(
          (name, value) ->
              Input.require(
                  name != null && STARROCKS_VARIABLES.contains(name) && value != null,
                  "Unsupported or missing boolean session variable: " + name));
    }
  }

  public static Double maxRowCount(Request request, String table) {
    var init = get(request);
    if (init == null || init.tableMaxRowCounts() == null) return null;
    return init.tableMaxRowCounts().entrySet().stream()
        .filter(e -> e.getKey().equalsIgnoreCase(table))
        .map(Map.Entry::getValue)
        .findFirst()
        .orElse(null);
  }

  public static String describe(Request request) {
    var init = get(request);
    return init == null
        ? "No demo prerequisite metadata or session variables were initialized."
        : "Declared demo initialization applied before plan construction: "
            + Json.MAPPER.valueToTree(init)
            + ". Metadata is supplied for this experiment, not measured from data. Initialization is excluded from target-rule events.";
  }

  public static Map<String, Object> capabilities(String database) {
    return Map.of(
        "tableMaxRowCounts",
        database.equals("calcite"),
        "sessionVariables",
        database.equals("starrocks") ? new TreeSet<>(STARROCKS_VARIABLES) : List.of(),
        "phase",
        "Before plan construction; not a target-rule event",
        "preparationRules",
        "Explicit ordered rules before the target, retained as separate stages");
  }

  private DemoInitialization() {}
}
