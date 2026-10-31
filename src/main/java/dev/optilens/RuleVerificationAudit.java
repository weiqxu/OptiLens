package dev.optilens;

import static dev.optilens.Model.*;

import java.nio.file.*;
import java.util.*;

/** Exhaustive triage, not a claim that source indexing or a failed match proves support. */
public final class RuleVerificationAudit {
  public static Map<String, Object> database(String database) {
    Engines.validateDatabase(database);
    var catalog = Engines.catalog(database);
    var cards =
        database.equals("calcite")
            ? Rules.cards()
            : database.equals("starrocks") ? StarRocks.rules() : Trafodion.rules();
    var cases = ExampleCases.all(database);
    var coverage =
        database.equals("calcite")
            ? RuleExamples.coverage()
            : database.equals("starrocks") ? StarRocks.coverage() : Trafodion.coverage();
    var statuses = new HashMap<String, RuleExamples.Coverage>();
    coverage.forEach(c -> statuses.put(c.id(), c));
    boolean installed = Boolean.TRUE.equals(((Map<?, ?>) catalog.get("runtime")).get("available"));
    var entries = new ArrayList<Map<String, Object>>();
    var counts = new TreeMap<String, Integer>();
    for (var rule : cards) {
      if (rule.category().equals("Common rule groups")) continue;
      var matching = cases.stream().filter(c -> c.targetRule().equals(rule.id())).toList();
      var evidence = statuses.get(rule.id());
      String verification = evidence == null ? "unverified" : evidence.status();
      boolean reference = rule.category().equals("Unmapped enum entries");
      String state =
          verification.equals("verified")
              ? "verified"
              : reference
                  ? "reference-only"
                  : !matching.isEmpty()
                      ? installed ? "rerun-or-repair-case" : "runtime-required"
                      : !rule.runnable() ? "configuration-and-case-required" : "case-required";
      var blockers = new ArrayList<String>();
      var actions = new ArrayList<String>();
      if (!verification.equals("verified") && !reference) {
        if (!installed) {
          blockers.add("runtime");
          actions.add("Install and validate the pinned runtime.");
        }
        if (matching.isEmpty()) {
          blockers.add("case");
          actions.add("Review the implementation and construct a targeted case.");
        }
        if (!rule.runnable()) {
          blockers.add("rule-configuration");
          actions.add(rule.unavailableReason());
        }
        if (!matching.isEmpty())
          actions.add("Run the common verifier; investigate errors or missing target changes.");
      }
      if (reference)
        actions.add(
            "Map this enum to a concrete implementation before treating it as an executable rule.");
      String name = rule.id().toLowerCase(Locale.ROOT);
      boolean physical =
          rule.category().toLowerCase(Locale.ROOT).contains("physical")
              || Set.of("implementation", "enforcer", "JDBC adapter").contains(rule.category());
      int priority =
          reference
              ? 3
              : !physical
                      && (name.contains("join")
                          || name.contains("filter")
                          || name.contains("aggregate")
                          || name.contains("distinct")
                          || name.contains("subquery"))
                  ? 1
                  : 2;
      var item = new LinkedHashMap<String, Object>();
      item.put("id", rule.id());
      item.put("category", rule.category());
      item.put("verification", verification);
      item.put("workState", state);
      item.put("priority", priority);
      item.put(
          "priorityBasis",
          "Catalog/name triage; not a reviewed cross-engine capability assessment");
      item.put("caseIds", matching.stream().map(ExampleCases.Case::id).toList());
      item.put("blockers", blockers);
      item.put("nextActions", actions);
      item.put("reason", evidence == null ? "No report available." : evidence.reason());
      item.put("source", rule.source());
      item.put("sourceReview", "Indexed; semantic prerequisite review not implied");
      entries.add(item);
      counts.merge(state, 1, Integer::sum);
    }
    return Map.of(
        "database",
        database,
        "engineVersion",
        catalog.get("engineVersion"),
        "runtimeInstalled",
        installed,
        "counts",
        counts,
        "entries",
        entries);
  }

  public static Map<String, Object> all() {
    return Map.of(
        "formatVersion",
        1,
        "note",
        "All catalog entries are accounted for. Missing cases, unavailable environments and failed matches do not prove missing optimizer capabilities.",
        "databases",
        List.of(database("calcite"), database("starrocks"), database("trafodion")));
  }

  public static void main(String[] args) throws Exception {
    Input.require(args.length == 1, "Usage: RuleVerificationAudit OUTPUT.json");
    Path output = Path.of(args[0]);
    if (output.toAbsolutePath().getParent() != null)
      Files.createDirectories(output.toAbsolutePath().getParent());
    Json.MAPPER.writeValue(output.toFile(), all());
  }

  private RuleVerificationAudit() {}
}
