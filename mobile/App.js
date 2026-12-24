// Made by Farbod Yekta.
import React, { useMemo, useState } from "react";
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import catalog from "./data/circuits.json";
import { simulateCircuit, generateTruthTable, FREE_PRESETS } from "./src/engine.js";

export default function App() {
  const [presetId, setPresetId] = useState("half-adder");
  const preset = useMemo(() => catalog.presets.find((p) => p.id === presetId) || catalog.presets[0], [presetId]);
  const [inputOverrides, setInputOverrides] = useState({});

  const activeCircuit = useMemo(() => ({
    nodes: preset.nodes.map((n) =>
      n.type === "INPUT" && inputOverrides[n.id] !== undefined ? { ...n, value: inputOverrides[n.id] } : n
    ),
    wires: preset.wires,
  }), [preset, inputOverrides]);

  const sim = useMemo(() => simulateCircuit(activeCircuit), [activeCircuit]);
  const table = useMemo(() => generateTruthTable(activeCircuit), [activeCircuit]);
  const inputNodes = activeCircuit.nodes.filter((n) => n.type === "INPUT");
  const outputNodes = activeCircuit.nodes.filter((n) => n.type === "OUTPUT");

  const toggleInput = (id, cur) => setInputOverrides((prev) => ({ ...prev, [id]: cur ? 0 : 1 }));

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>CircuitForge Lab</Text>
        <Text style={styles.subtitle}>Mobile Digital Logic Companion</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
          {catalog.presets.map((p) => (
            <TouchableOpacity
              key={p.id}
              style={[styles.chip, presetId === p.id && styles.chipActive]}
              onPress={() => { setPresetId(p.id); setInputOverrides({}); }}
            >
              <Text style={styles.chipText}>{p.name}{FREE_PRESETS.has(p.id) ? "" : " (Pro)"}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{preset.name}</Text>
          <Text style={styles.cardDesc}>{preset.description}</Text>
          <Text style={styles.bus}>
            IN: {sim.probes.inputBinary} ({sim.probes.inputHex})   |   OUT: {sim.probes.outputBinary} ({sim.probes.outputHex})
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Toggle Inputs</Text>
          <View style={styles.row}>
            {inputNodes.map((n) => {
              const v = sim.nodeOutputs[n.id]?.[0] ? 1 : 0;
              return (
                <TouchableOpacity key={n.id} style={[styles.sw, v && styles.swOn]} onPress={() => toggleInput(n.id, v)}>
                  <Text style={styles.swText}>{n.label}: {v}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={[styles.cardTitle, { marginTop: 14 }]}>Live Outputs</Text>
          <View style={styles.row}>
            {outputNodes.map((n) => {
              const v = sim.nodeStates[n.id]?.value ? 1 : 0;
              return (
                <View key={n.id} style={[styles.led, v && styles.ledOn]}>
                  <Text style={styles.swText}>{n.label}: {v ? "HIGH" : "LOW"}</Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Truth Table ({table.rows.length} rows)</Text>
          {table.rows.slice(0, 8).map((r, idx) => (
            <Text key={idx} style={styles.ttRow}>
              [{r.inputs.join(" ")}] → [{r.outputs.join(" ")}]
            </Text>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#090e1a" },
  container: { padding: 16, gap: 12 },
  title: { color: "#f8fafc", fontSize: 22, fontWeight: "800" },
  subtitle: { color: "#94a3b8", fontSize: 13, marginBottom: 4 },
  chips: { flexDirection: "row", marginBottom: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "#141f38", marginRight: 8, borderWidth: 1, borderColor: "#334155" },
  chipActive: { borderColor: "#10b981", backgroundColor: "#102826" },
  chipText: { color: "#e2e8f0", fontSize: 12, fontWeight: "700" },
  card: { backgroundColor: "#0f172a", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#1e293b" },
  cardTitle: { color: "#f8fafc", fontSize: 15, fontWeight: "700", marginBottom: 6 },
  cardDesc: { color: "#94a3b8", fontSize: 12.5, marginBottom: 8 },
  bus: { color: "#38bdf8", fontFamily: "monospace", fontSize: 12.5, fontWeight: "700" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sw: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: "#1e293b" },
  swOn: { backgroundColor: "#10b981" },
  led: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: "#1e293b", borderWidth: 1, borderColor: "#475569" },
  ledOn: { backgroundColor: "#065f46", borderColor: "#34d399" },
  swText: { color: "#f8fafc", fontWeight: "700", fontSize: 12 },
  ttRow: { color: "#cbd5e1", fontFamily: "monospace", fontSize: 12, marginTop: 3 },
});
