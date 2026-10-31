package dev.optilens;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class PhysicalConversionTest {
  @Test
  void nativeConversionsAreExplicitlyCompileOnlyAndExcludedOperatorsRemainUnavailable()
      throws Exception {
    for (var c : ExampleCases.all("calcite")) {
      if (!c.targetRule().startsWith("EnumerableRules.")
          && !c.targetRule().startsWith("Bindables.")) continue;
      assertTrue(Rules.get(c.targetRule()).card().conditions().contains("Compile-only"));
      System.out.println("Verifying physical conversion " + c.id());
      var run = new Optimizer().optimize(c.input());
      assertTrue(assertDoesNotThrow(() -> CaseVerifier.assess(c, run), c.id()) > 0, c.id());
      assertTrue(run.limitations().stream().anyMatch(s -> s.contains("executable physical plan")));
    }
    assertThrows(
        IllegalArgumentException.class,
        () -> Rules.get("EnumerableRules.ENUMERABLE_TABLE_MODIFICATION_RULE"));
  }
}
