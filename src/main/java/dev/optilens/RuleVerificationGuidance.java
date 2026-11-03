package dev.optilens;

import static dev.optilens.Model.*;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

/** Read-only explanations. Diagnostics and prerequisite suggestions never grant verification. */
final class RuleVerificationGuidance {
  static Map<String, Object> describe(String database, RuleCard rule, boolean installed) {
    var coverage = ExampleVerification.coverage(database, rule.id());
    String status = coverage == null ? "unverified" : coverage.status();
    var reasons = new LinkedHashSet<String>();
    var actions = new LinkedHashSet<String>();
    var result = new LinkedHashMap<String, Object>();
    result.put("status", status);
    result.put(
        "note",
        "Missing verification is not proof that the database lacks this transformation. Suggestions are prerequisites to investigate, not confirmed rejection branches for your input.");
    if (!status.equals("verified")) {
      boolean reference = rule.category().equals("Unmapped enum entries");
      if (reference) {
        reasons.add(
            "This catalog entry is an enum reference without a mapped executable implementation.");
        actions.add(
            "Map the enum to a concrete rule implementation before constructing or verifying an execution example.");
      } else {
        reasons.add(
            coverage == null
                ? "No reproducible case with a current verified target-rule transformation is available."
                : coverage.reason());
        if (!installed) {
          reasons.add(
              "The optimizer runtime is not installed in the current environment; browsing does not execute a rule.");
          actions.add(
              "Install the pinned engine runtime and validate its provenance before rerunning the case.");
        }
        if (!rule.runnable()) {
          reasons.add(rule.unavailableReason());
          actions.add(
              "Provide the required adapter configuration or metadata before enabling this rule for experiments.");
        }
        switch (status) {
          case "stale" ->
              actions.add(
                  "Rerun the common case verifier on the current case, adapter and installed engine build; replace the bundled report only after it passes.");
          case "failed" ->
              actions.add(
                  "Inspect the current case verification report, repair the reported error or missing target change, and rerun verification.");
          case "skipped" ->
              actions.add(
                  "Resolve the runtime/provenance requirement reported by the verifier, then rerun the case.");
          case "verified-no-change" -> {
            reasons.add(
                "A verified no-change control is not positive evidence of a transformation.");
            actions.add(
                "Keep the negative control and add a separate positive case that records a real target-rule change.");
          }
          default ->
              actions.add(
                  "Construct a targeted input and verify a real change from this rule; preparation rules must be recorded separately.");
        }
        if (status.equals("failed") || status.equals("skipped")) {
          var ids = new HashMap<String, String>();
          ExampleCases.all(database).stream()
              .filter(c -> c.targetRule().equals(rule.id()))
              .forEach(c -> ids.put(c.id(), ExampleCases.hash(c)));
          for (var entry : ExampleVerification.report(database).path("report").path("results"))
            if (Objects.equals(
                    ids.get(entry.path("caseId").asText()), entry.path("caseHash").asText())
                && entry.path("status").asText().equals(status)) {
              String reason = entry.path("reason").asText();
              reasons.add(
                  "Current verifier result for "
                      + entry.path("caseId").asText()
                      + ": "
                      + (reason.length() > 1600
                          ? reason.substring(0, 1600) + "… (truncated)"
                          : reason));
            }
        }
        addPrerequisites(database, rule, reasons, actions);
        var historical = RuleVerificationAudit.probe(database, rule.id());
        if (historical != null) addProbe(historical, reasons, actions, result);
      }
      actions.add(
          "After a successful native target change, run the common verifier and refresh the bundled evidence report. A proposed setup or illustrative diagram alone cannot mark this rule Verified.");
    }
    result.put("reasons", List.copyOf(reasons));
    result.put("nextActions", List.copyOf(actions));
    return result;
  }

  private static void addPrerequisites(
      String db, RuleCard rule, Set<String> reasons, Set<String> actions) {
    if (db.equals("calcite")) {
      switch (rule.category()) {
        case "JDBC adapter" ->
            actions.add(
                "Configure the JDBC dialect, table adapter and convention for a compile-only fixture; do not execute user queries to obtain demonstration evidence.");
        case "Materialized views" ->
            actions.add(
                "Register a materialized view and its matching metadata, then provide an input that can be rewritten to that view.");
        case "Streaming queries" ->
            actions.add(
                "Register a streaming table and construct the required stream/delta input shape.");
        case "Measures" ->
            actions.add("Initialize MEASURE types and a compatible schema/expression fixture.");
        case "Spatial rules" ->
            actions.add(
                "Register the required spatial functions and compatible geometry types before constructing the input.");
        case "Enumerable physical rules", "Bindable physical rules" ->
            actions.add(
                "Construct the required logical/physical input and conventions with explicit preparation stages. Observe a native conversion candidate without claiming a complete executable plan.");
        default -> {}
      }
    }
    var documented = Prerequisites.DATA.path("rules").path(rule.id());
    for (var reason : documented.path("reasons")) reasons.add(reason.asText());
    for (var action : documented.path("nextActions")) actions.add(action.asText());
  }

  private static void addProbe(
      Map<String, Object> historical,
      Set<String> reasons,
      Set<String> actions,
      Map<String, Object> result) {
    JsonNode details = Json.MAPPER.valueToTree(historical.get("details"));
    switch (details.path("status").asText()) {
      case "no-observable-change" -> {
        reasons.add(
            "The historical fixture corpus produced no observable target-rule change. Recorded attempts do not prove check() passed or explain a specific rejection branch.");
        actions.add(
            "Preserve a matching pattern through input construction; inspect session switches, phase requirements and semantic properties that may not appear in plan text.");
      }
      case "no-match" -> {
        reasons.add("No target attempt was recorded on the historical fixture corpus.");
        actions.add(
            "Build the operator shape and required attributes for the native pattern, including any explicitly recorded preparation phase.");
      }
      case "requires-configuration" -> {
        reasons.add(
            "The historical probe could not instantiate this rule with its available configuration.");
        actions.add(
            "Provide an explicit typed rule configuration/factory and a fixture that supplies its constructor dependencies.");
      }
      case "requires-environment-or-fixture" -> {
        reasons.add(
            "Some historical fixtures failed native checks or execution; the samples below describe those fixtures, not the cause for every input.");
        actions.add(
            "Repair the fixture, planner phase or metadata shown in the diagnostic samples, then rerun the target without counting preparation effects.");
      }
      default -> {}
    }
    if (details.has("manualAttempts")) {
      reasons.add(
          "Historical manual probes recorded "
              + details.path("manualAttempts").asInt()
              + " requests and "
              + details.path("candidateObservations").asInt()
              + " candidate observations for this rule; this is not a current verification result.");
      for (var error : details.path("errorSamples"))
        if (error.path("fixture").asText().equals("sort")
            && error.path("error").asText().equals("native-exit--6")) {
          reasons.add(
              "A historical sort fixture ended with native-exit--6. This same fixture failed across multiple rules, so its exact failure stage/cause is unresolved.");
          actions.add(
              "Capture native stderr and a stack trace for the sort fixture; isolate construction/preparation failures before diagnosing this rule.");
          break;
        }
    }
    var diagnostics = new LinkedHashMap<String, Object>();
    diagnostics.put(
        "authority",
        "Historical diagnostic only; not rerun when this page is opened and never grants verification.");
    diagnostics.put("resource", historical.get("resource"));
    for (String key :
        List.of(
            "status",
            "reason",
            "attemptedFixtures",
            "matchingFixtures",
            "manualAttempts",
            "candidateObservations")) if (details.has(key)) diagnostics.put(key, details.get(key));
    var samples = new ArrayList<String>();
    for (var sample : details.path("errorSamples")) {
      if (samples.size() >= 3) break;
      String text = sample.isTextual() ? sample.asText() : sample.toString();
      samples.add(text.length() > 1600 ? text.substring(0, 1600) + "… (truncated)" : text);
    }
    diagnostics.put("errorSamples", samples);
    diagnostics.put(
        "sampleNote",
        "Up to three recorded error samples; counts refer to the historical fixture corpus. matchingFixtures counts fixtures with attempts, not confirmed successful checks.");
    result.put("diagnostics", diagnostics);
  }

  private static final class Prerequisites {
    static final JsonNode DATA = ExampleCases.resource("/rule-browser/verification-guidance.json");
  }

  private RuleVerificationGuidance() {}
}
